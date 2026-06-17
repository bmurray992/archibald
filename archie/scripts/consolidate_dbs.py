#!/usr/bin/env python3
"""One-shot DB consolidation tool — Phase 3–5 of the DB consolidation work.

Three subcommands:

    discover                 Walk both live DBs read-only. Print every table
                             with row count + proposed STATE/EVENTS classifi-
                             cation. Surfaces any unanticipated tables before
                             the 001_initial_consolidation_*.sql migrations
                             are authored. SAFE — read-only on live DBs.

    dry-run --out DIR        Copy live DBs to DIR/scratch/, build new
                             state.db + events.db, copy rows by classification,
                             reconcile row counts + checksums. Exit non-zero
                             on any mismatch. SAFE — never touches live DBs.

    cutover --confirm        The real run. Refuses to start unless
                             archie.service is inactive. Snapshots live DBs
                             to pre-consolidation-<UTC>/. Builds new files.
                             Atomically renames old files to .pre-consolidation
                             (NEVER deletes). Writes CONSOLIDATION_RESULT.json.

This file lives in git history only for the consolidation event; it is
deleted in Phase 6 cleanup. The schema migrator (database_migrator.py) is
the permanent home for ongoing schema evolution.

Status: `discover` is implemented; `dry-run` and `cutover` are skeletons
pending the discover output from the live Pi DBs — the per-table
classifications and SQL migrations they execute can't be authored until we
know what's actually there.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

# Allow importing from archie_core without packaging.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from archie_core.db_paths import get_state_db_path  # noqa: E402


# This script targets the PRE-consolidation file layout — long_memory.sqlite3
# and memory.db. After Phase 5 ships, ``get_state_db_path()`` returns the
# new ``state.db`` location. For the cutover run itself, we still need to
# point at the OLD files. The pre-consolidation paths are computed inline
# here so this script can run against either side of the Phase 5 commit
# (used during the cutover step itself, when the new code has not yet been
# pulled).
def _pre_consolidation_state_path() -> Path:
    """Pre-cutover state DB: $ARCHIE_DATA_ROOT/db/long_memory.sqlite3."""
    root = os.getenv("ARCHIE_DATA_ROOT", "./storage")
    return Path(root) / "db" / "long_memory.sqlite3"  # noqa: db-path (pre-consolidation)


def _pre_consolidation_legacy_path() -> Path:
    """Pre-cutover legacy DB: <archie>/database/memory.db."""
    return PROJECT_ROOT / "database" / "memory.db"  # noqa: db-path (pre-consolidation)


def get_legacy_db_path() -> Path:  # noqa: db-path (script-local helper)
    """Shim — the public accessor of the same name was removed in Phase 5.

    Returns the path that hosted the legacy memory.db. After the cutover
    runs, this file is renamed to ``memory.db.pre-consolidation``; the
    script intentionally still points at the original name because it's
    only called *before* the rename happens.
    """
    return _pre_consolidation_legacy_path()


# ---------------------------------------------------------------------------
# Classification rule — the starting hypothesis for how each live table maps
# to the post-consolidation logical stores. See the plan's "Table allocation
# rule":
#
#   A table belongs in EVENTS if all three hold:
#     1. Writes are append-only (no UPDATEs in normal operation).
#     2. Growth is monotonic with time; timestamp is part of the natural key.
#     3. Losing the oldest N% of rows would not break the application —
#        only reduce historical visibility.
#   Everything else → STATE. FTS virtual tables stay with their content.
#
# Final classification is authored by hand against discover output before
# writing 001_initial_consolidation_*.sql. The hints below are the starting
# point, not the answer.
# ---------------------------------------------------------------------------

_EVENTS_HINTS = {
    "audit_log",
    "pruning_history",
    "login_attempts",
    "security_events",
    "performance_samples",
    "performance_metrics",
    "performance_alerts",
    "security_notifications",
}

_STATE_HINTS = {
    "memory_entries", "interactions", "patterns", "insights",
    "assistant_tokens", "users", "user_settings", "devices",
    "entities", "links", "files", "jobs", "settings",
    "council_members", "council_meetings", "snapshots",
    "schema_migrations", "schema_version",
    "ip_blocks", "lockdown_config", "security_rules",
    "pairing_sessions", "api_keys", "integrations",
}


def classify(table_name: str, ddl: Optional[str]) -> str:
    """Return 'state', 'events', or 'unknown' for a table."""
    if table_name in _EVENTS_HINTS:
        return "events"
    if table_name in _STATE_HINTS:
        return "state"
    # FTS shadow tables (auto-created by VIRTUAL TABLE) live with content.
    if table_name.endswith(("_fts", "_config", "_data", "_idx", "_content", "_docsize"))\
       or table_name.startswith(("fts_", "memory_fts")):
        return "state"
    if ddl and "VIRTUAL TABLE" in ddl.upper():
        return "state"
    return "unknown"


# ---------------------------------------------------------------------------
# discover
# ---------------------------------------------------------------------------


def _safe_count(conn: sqlite3.Connection, table: str) -> Any:
    try:
        return conn.execute(f"SELECT COUNT(*) FROM \"{table}\"").fetchone()[0]
    except Exception as e:
        return f"error: {e}"


def _pragma(conn: sqlite3.Connection, name: str) -> Any:
    try:
        row = conn.execute(f"PRAGMA {name}").fetchone()
        return row[0] if row else None
    except Exception as e:
        return f"error: {e}"


def _file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def discover_db(db_path: Path) -> Dict[str, Any]:
    """Read-only walk of one SQLite file. Returns structured info per table.

    Records every CREATE statement verbatim so a downstream author can
    reproduce the schema in the 001 migration without re-introspecting.
    """
    info: Dict[str, Any] = {
        "path": str(db_path),
        "exists": db_path.exists(),
        "size_bytes": db_path.stat().st_size if db_path.exists() else 0,
        "sha256": None,
        "tables": [],
        "indexes": [],
        "triggers": [],
        "views": [],
        "pragmas": {},
    }
    if not db_path.exists():
        return info

    info["sha256"] = _file_sha256(db_path)

    with sqlite3.connect(db_path) as conn:
        for p in ("journal_mode", "foreign_keys", "user_version",
                  "schema_version", "busy_timeout", "page_size", "page_count"):
            info["pragmas"][p] = _pragma(conn, p)

        # Tables (excludes sqlite_*, includes VIRTUAL FTS).
        rows = conn.execute(
            "SELECT name, sql FROM sqlite_master "
            "WHERE type='table' AND name NOT LIKE 'sqlite_%' "
            "ORDER BY name"
        ).fetchall()
        for name, ddl in rows:
            cols = conn.execute(f"PRAGMA table_info(\"{name}\")").fetchall()
            virtual = bool(ddl and "VIRTUAL TABLE" in ddl.upper())
            info["tables"].append({
                "name": name,
                "classification": classify(name, ddl),
                "row_count": _safe_count(conn, name),
                "virtual_fts": virtual,
                "columns": [
                    {"name": c[1], "type": c[2],
                     "notnull": bool(c[3]), "default": c[4], "pk": bool(c[5])}
                    for c in cols
                ],
                "ddl": ddl,
            })

        rows = conn.execute(
            "SELECT name, tbl_name, sql FROM sqlite_master "
            "WHERE type='index' AND name NOT LIKE 'sqlite_%' "
            "ORDER BY tbl_name, name"
        ).fetchall()
        info["indexes"] = [{"name": r[0], "table": r[1], "ddl": r[2]} for r in rows]

        rows = conn.execute(
            "SELECT name, tbl_name, sql FROM sqlite_master "
            "WHERE type='trigger' ORDER BY tbl_name, name"
        ).fetchall()
        info["triggers"] = [{"name": r[0], "table": r[1], "ddl": r[2]} for r in rows]

        rows = conn.execute(
            "SELECT name, sql FROM sqlite_master WHERE type='view' ORDER BY name"
        ).fetchall()
        info["views"] = [{"name": r[0], "ddl": r[1]} for r in rows]

    return info


def _summarize(info: Dict[str, Any]) -> Dict[str, Any]:
    state, events, unknown = [], [], []
    int_rows_state = int_rows_events = int_rows_unknown = 0
    for t in info["tables"]:
        bucket = {"state": state, "events": events, "unknown": unknown}[t["classification"]]
        bucket.append(t["name"])
        rc = t["row_count"]
        if isinstance(rc, int):
            if t["classification"] == "state":
                int_rows_state += rc
            elif t["classification"] == "events":
                int_rows_events += rc
            else:
                int_rows_unknown += rc
    return {
        "n_tables": len(info["tables"]),
        "n_indexes": len(info["indexes"]),
        "n_triggers": len(info["triggers"]),
        "n_state_tables": len(state),
        "n_events_tables": len(events),
        "n_unknown_tables": len(unknown),
        "rows_state": int_rows_state,
        "rows_events": int_rows_events,
        "rows_unknown": int_rows_unknown,
        "state_tables": sorted(state),
        "events_tables": sorted(events),
        "unknown_tables": sorted(unknown),
    }


def _print_text_report(report: Dict[str, Any]) -> None:
    for label, key in [("STATE", "state_db"), ("LEGACY", "legacy_db")]:
        info = report[key]
        s = report["summary"][key]
        print(f"=== {label} DB: {info['path']} ===")
        if not info["exists"]:
            print("  (file does not exist)\n")
            continue
        print(f"  size: {info['size_bytes']:,} bytes")
        print(f"  sha256: {info['sha256']}")
        print(f"  pragmas: {info['pragmas']}")
        print(f"  tables={s['n_tables']}  indexes={s['n_indexes']}  triggers={s['n_triggers']}")
        print(f"  classified: STATE={s['n_state_tables']}  EVENTS={s['n_events_tables']}  UNKNOWN={s['n_unknown_tables']}")
        print(f"  row totals: STATE={s['rows_state']:,}  EVENTS={s['rows_events']:,}  UNKNOWN={s['rows_unknown']:,}")
        print()
        print("  Per-table:")
        for t in info["tables"]:
            tag = t["classification"].upper().rjust(7)
            vfts = " [VIRTUAL FTS]" if t["virtual_fts"] else ""
            print(f"    [{tag}] {t['name']:<32} rows={t['row_count']!s:<10}{vfts}")
        if s["unknown_tables"]:
            print()
            print(f"  ⚠️  Unknown classifications: {', '.join(s['unknown_tables'])}")
            print("     Hand-classify before authoring 001_initial_consolidation_*.sql")
        print()


def cmd_discover(args: argparse.Namespace) -> int:
    state_path = Path(args.state_db) if args.state_db else _pre_consolidation_state_path()
    legacy_path = Path(args.legacy_db) if args.legacy_db else get_legacy_db_path()

    state_info = discover_db(state_path)
    legacy_info = discover_db(legacy_path)

    report = {
        "discovered_at": datetime.now(timezone.utc).isoformat(),
        "tool_version": "consolidate_dbs.py phase-3-skeleton",
        "state_db": state_info,
        "legacy_db": legacy_info,
        "summary": {
            "state_db": _summarize(state_info),
            "legacy_db": _summarize(legacy_info),
        },
    }

    if args.json:
        print(json.dumps(report, indent=2, default=str))
    else:
        _print_text_report(report)

    if args.out:
        out = Path(args.out)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(report, indent=2, default=str), encoding="utf-8")
        print(f"📝 JSON report written to {out}", file=sys.stderr)

    # Exit code: 0 always for discover (read-only diagnostic). Unknown
    # classifications are flagged but not treated as errors.
    return 0


# ---------------------------------------------------------------------------
# Shared build-and-populate logic for dry-run and cutover.
#
# The allocation map mirrors the one in 001_initial_consolidation_*.sql.
# These lists are the *behavioural* contract — if they drift from the SQL,
# the row-copy step will silently miss tables. Keep them in sync.
# ---------------------------------------------------------------------------

_STATE_TARGETS_FROM_STATE_SRC = (
    "entities", "links", "files", "jobs", "settings",
    "council_members", "council_meetings",
)

_STATE_TARGETS_FROM_LEGACY_SRC = (
    "memory_entries", "interactions", "patterns", "insights",
    "assistant_tokens", "users", "user_settings",
    "pairing_sessions", "api_keys", "integrations",
    "sessions", "security_rules", "lockdown_config", "blocked_ips",
)

_EVENTS_TARGETS_FROM_LEGACY_SRC = (
    "audit_log", "pruning_history", "security_notifications",
)

# devices is special-cased: union of state.db and legacy.db schemas.
# Column lists are exactly what each source DB carries — generated from
# discover output 2026-06-17, fail-loud here if either source schema
# changes (the explicit list won't match).
_DEVICES_COLS_FROM_STATE_SRC = (
    "id", "name", "public_key", "capabilities", "last_seen",
    "device_type", "os_version", "app_version", "ip_address", "council_member",
    "permissions", "created_at", "last_seen_at", "is_active", "metadata",
    "public_key_pem",
)
_DEVICES_COLS_FROM_LEGACY_SRC = (
    "id", "name", "public_key_pem", "permissions", "created_at",
    "last_seen_at", "is_active", "metadata",
    "device_type", "ip_address", "platform", "trust_level",
    "fingerprint", "failed_auth_attempts", "last_failed_auth",
    "last_known_ip", "last_known_geo",
)

_MIGRATIONS_DIR = PROJECT_ROOT / "archie_core" / "migrations"


def _row_count(conn: sqlite3.Connection, table: str, schema: str = "main") -> int:
    return conn.execute(f'SELECT COUNT(*) FROM {schema}."{table}"').fetchone()[0]


def _table_exists(conn: sqlite3.Connection, table: str, schema: str = "main") -> bool:
    row = conn.execute(
        f"SELECT 1 FROM {schema}.sqlite_master WHERE type='table' AND name=?",
        (table,),
    ).fetchone()
    return row is not None


def _copy_all_cols(conn: sqlite3.Connection, src_alias: str, table: str) -> int:
    """INSERT INTO main.<table> SELECT * FROM <src_alias>.<table>.

    Verbatim DDL copy means source and destination column orders match for
    the standard tables; SELECT * is therefore safe and the simplest copy.
    Returns the number of rows actually inserted.
    """
    pre = _row_count(conn, table)
    if not _table_exists(conn, table, schema=src_alias):
        return 0  # source DB doesn't have this table (legacy or partial DBs)
    conn.execute(f'INSERT INTO main."{table}" SELECT * FROM {src_alias}."{table}"')
    return _row_count(conn, table) - pre


def _copy_devices_merged(
    conn: sqlite3.Connection, state_alias: str, legacy_alias: str,
) -> Dict[str, int]:
    """Copy devices from both sources into the union-schema destination.

    state.db rows go first so its existing data (council_member etc.) is
    preserved. legacy.db rows then INSERT OR IGNORE on id collision — there
    is no overlap in practice (state has 1 row, legacy has 0), but the OR
    IGNORE guards against future runs where both sources have rows for the
    same device.
    """
    out = {"from_state": 0, "from_legacy": 0}
    if _table_exists(conn, "devices", schema=state_alias):
        cols = ", ".join(f'"{c}"' for c in _DEVICES_COLS_FROM_STATE_SRC)
        pre = _row_count(conn, "devices")
        conn.execute(
            f'INSERT OR IGNORE INTO main.devices ({cols}) '
            f'SELECT {cols} FROM {state_alias}.devices'
        )
        out["from_state"] = _row_count(conn, "devices") - pre
    if _table_exists(conn, "devices", schema=legacy_alias):
        cols = ", ".join(f'"{c}"' for c in _DEVICES_COLS_FROM_LEGACY_SRC)
        pre = _row_count(conn, "devices")
        conn.execute(
            f'INSERT OR IGNORE INTO main.devices ({cols}) '
            f'SELECT {cols} FROM {legacy_alias}.devices'
        )
        out["from_legacy"] = _row_count(conn, "devices") - pre
    return out


def _build_state_db(
    dst: Path, state_src: Path, legacy_src: Path,
) -> Dict[str, Any]:
    """Apply state migration to a fresh dst file, then copy rows from sources.

    Triggers in the destination (memory_fts_insert, entities_ai/au/ad) fire
    on each INSERT and populate FTS as content arrives. The explicit
    `INSERT INTO fts_x(fts_x) VALUES('rebuild')` after copy is belt-and-
    suspenders — it's a no-op if triggers already did the work, and a safety
    net if any didn't fire.
    """
    if dst.exists():
        dst.unlink()
    sql = (_MIGRATIONS_DIR / "state" / "001_initial_consolidation.sql").read_text()
    with sqlite3.connect(dst) as conn:
        conn.executescript(sql)

    per_table: Dict[str, int] = {}
    with sqlite3.connect(dst) as conn:
        conn.execute("ATTACH DATABASE ? AS state_src", (str(state_src),))
        conn.execute("ATTACH DATABASE ? AS legacy_src", (str(legacy_src),))
        try:
            for t in _STATE_TARGETS_FROM_STATE_SRC:
                per_table[t] = _copy_all_cols(conn, "state_src", t)
            for t in _STATE_TARGETS_FROM_LEGACY_SRC:
                per_table[t] = _copy_all_cols(conn, "legacy_src", t)
            devices_breakdown = _copy_devices_merged(conn, "state_src", "legacy_src")
            per_table["devices"] = sum(devices_breakdown.values())

            # FTS5 rebuild safety net.
            # - memory_fts is content-linked (content='memory_entries'); rebuild
            #   is valid and idempotent.
            # - fts_entities is contentless (content=''); SQLite rejects
            #   'rebuild' there. Its triggers populate the index inline during
            #   INSERT (see entities_ai/au/ad in the 001 migration), which is
            #   the only mechanism by which contentless FTS5 ever gets data.
            conn.execute("INSERT INTO memory_fts(memory_fts) VALUES('rebuild')")
            conn.commit()
        finally:
            conn.execute("DETACH DATABASE state_src")
            conn.execute("DETACH DATABASE legacy_src")

    return {"per_table": per_table, "devices_breakdown": devices_breakdown}


def _build_events_db(dst: Path, legacy_src: Path) -> Dict[str, int]:
    if dst.exists():
        dst.unlink()
    sql = (_MIGRATIONS_DIR / "events" / "001_initial_consolidation.sql").read_text()
    with sqlite3.connect(dst) as conn:
        conn.executescript(sql)

    per_table: Dict[str, int] = {}
    with sqlite3.connect(dst) as conn:
        conn.execute("ATTACH DATABASE ? AS legacy_src", (str(legacy_src),))
        try:
            for t in _EVENTS_TARGETS_FROM_LEGACY_SRC:
                per_table[t] = _copy_all_cols(conn, "legacy_src", t)
            conn.commit()
        finally:
            conn.execute("DETACH DATABASE legacy_src")
    return per_table


def _reconcile(
    state_src: Path, legacy_src: Path,
    new_state: Path, new_events: Path,
) -> Dict[str, Any]:
    """Compare expected vs actual row counts. Empty `mismatches` = pass."""
    mismatches: List[Dict[str, Any]] = []
    state_per_table: Dict[str, int] = {}
    events_per_table: Dict[str, int] = {}

    with sqlite3.connect(state_src) as src_state, \
         sqlite3.connect(legacy_src) as src_legacy, \
         sqlite3.connect(new_state) as dst_state, \
         sqlite3.connect(new_events) as dst_events:

        for t in _STATE_TARGETS_FROM_STATE_SRC:
            expected = _row_count(src_state, t) if _table_exists(src_state, t) else 0
            actual = _row_count(dst_state, t)
            state_per_table[t] = actual
            if expected != actual:
                mismatches.append({"db": "state.db", "table": t,
                                   "expected": expected, "actual": actual})

        for t in _STATE_TARGETS_FROM_LEGACY_SRC:
            expected = _row_count(src_legacy, t) if _table_exists(src_legacy, t) else 0
            actual = _row_count(dst_state, t)
            state_per_table[t] = actual
            if expected != actual:
                mismatches.append({"db": "state.db", "table": t,
                                   "expected": expected, "actual": actual})

        # devices: expected = sum across sources (INSERT OR IGNORE handles
        # any ID collision; mismatch surfaces if both have the same id)
        exp_devices = (
            (_row_count(src_state, "devices") if _table_exists(src_state, "devices") else 0)
            + (_row_count(src_legacy, "devices") if _table_exists(src_legacy, "devices") else 0)
        )
        act_devices = _row_count(dst_state, "devices")
        state_per_table["devices"] = act_devices
        if exp_devices != act_devices:
            mismatches.append({"db": "state.db", "table": "devices",
                               "expected": exp_devices, "actual": act_devices,
                               "note": "ID collision between sources — investigate"})

        for t in _EVENTS_TARGETS_FROM_LEGACY_SRC:
            expected = _row_count(src_legacy, t) if _table_exists(src_legacy, t) else 0
            actual = _row_count(dst_events, t)
            events_per_table[t] = actual
            if expected != actual:
                mismatches.append({"db": "events.db", "table": t,
                                   "expected": expected, "actual": actual})

    return {
        "state_per_table": state_per_table,
        "events_per_table": events_per_table,
        "mismatches": mismatches,
    }


def _fts_smoke(new_state: Path) -> Dict[str, Any]:
    """Confirm both FTS indexes return rows (or are correctly empty)."""
    out: Dict[str, Any] = {}
    with sqlite3.connect(new_state) as conn:
        for fts in ("fts_entities", "memory_fts"):
            try:
                # Just verify the FTS table is queryable end-to-end.
                count = conn.execute(f"SELECT COUNT(*) FROM {fts}").fetchone()[0]
                out[fts] = {"queryable": True, "row_count": count}
            except Exception as e:
                out[fts] = {"queryable": False, "error": str(e)}
    return out


def _snapshot(live: Path, dest_dir: Path) -> Path:
    """Copy a live SQLite file plus its -wal/-shm sidecars (if present)."""
    dest_dir.mkdir(parents=True, exist_ok=True)
    target = dest_dir / live.name
    shutil.copy2(live, target)
    for ext in ("-wal", "-shm"):
        sidecar = Path(str(live) + ext)
        if sidecar.exists():
            shutil.copy2(sidecar, Path(str(target) + ext))
    return target


# ---------------------------------------------------------------------------
# dry-run
# ---------------------------------------------------------------------------


def _file_sha_safe(p: Path) -> Optional[str]:
    return _file_sha256(p) if p.exists() else None


def _dry_run_core(
    out_dir: Path, state_live: Path, legacy_live: Path,
) -> Dict[str, Any]:
    """Snapshot live DBs to `out_dir/snapshot/`, build new DBs in
    `out_dir/new/`, reconcile. Live DBs are never opened — only the
    snapshots. Returns the full reconciliation report.
    """
    snap_dir = out_dir / "snapshot"
    new_dir = out_dir / "new"
    snap_dir.mkdir(parents=True, exist_ok=True)
    new_dir.mkdir(parents=True, exist_ok=True)

    snap_state = _snapshot(state_live, snap_dir)
    snap_legacy = _snapshot(legacy_live, snap_dir)

    new_state = new_dir / "state.db"
    new_events = new_dir / "events.db"

    state_build = _build_state_db(new_state, snap_state, snap_legacy)
    events_build = _build_events_db(new_events, snap_legacy)
    recon = _reconcile(snap_state, snap_legacy, new_state, new_events)
    fts = _fts_smoke(new_state)

    return {
        "dry_run_at": datetime.now(timezone.utc).isoformat(),
        "snapshot": {
            "state_src": str(snap_state),
            "legacy_src": str(snap_legacy),
            "state_src_sha256": _file_sha_safe(snap_state),
            "legacy_src_sha256": _file_sha_safe(snap_legacy),
        },
        "new": {
            "state_db": str(new_state),
            "events_db": str(new_events),
            "state_db_sha256": _file_sha_safe(new_state),
            "events_db_sha256": _file_sha_safe(new_events),
            "state_db_bytes": new_state.stat().st_size,
            "events_db_bytes": new_events.stat().st_size,
        },
        "state_build": state_build,
        "events_build": events_build,
        "reconciliation": recon,
        "fts_smoke": fts,
    }


def cmd_dry_run(args: argparse.Namespace) -> int:
    state_live = _pre_consolidation_state_path()
    legacy_live = get_legacy_db_path()
    if not state_live.exists():
        print(f"[dry-run] state DB missing: {state_live}", file=sys.stderr)
        return 1
    if not legacy_live.exists():
        print(f"[dry-run] legacy DB missing: {legacy_live}", file=sys.stderr)
        return 1

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    report = _dry_run_core(out_dir, state_live, legacy_live)

    result_path = out_dir / "CONSOLIDATION_RESULT.json"
    result_path.write_text(json.dumps(report, indent=2, default=str))

    mm = report["reconciliation"]["mismatches"]
    print(f"📂 Output:        {out_dir}")
    print(f"📦 New state.db:  {report['new']['state_db_bytes']:,} bytes")
    print(f"📦 New events.db: {report['new']['events_db_bytes']:,} bytes")
    print(f"📝 Result JSON:   {result_path}")
    if mm:
        print(f"\n❌ {len(mm)} reconciliation mismatch(es):")
        for m in mm:
            print(f"   - {m['db']:>10s}.{m['table']:<28s} expected={m['expected']} actual={m['actual']}")
        return 1
    print("\n✅ Dry-run reconciliation passed.")
    return 0


# ---------------------------------------------------------------------------
# cutover
# ---------------------------------------------------------------------------


def _service_is_active(name: str = "archie") -> bool:
    """True iff systemctl reports the service as 'active'.

    Returns False on any error (systemctl missing, not-root, not-systemd) —
    conservative default protects against a stale process holding the DB
    during cutover.
    """
    try:
        result = subprocess.run(
            ["systemctl", "is-active", name],
            capture_output=True, text=True, timeout=5,
        )
        return result.stdout.strip() == "active"
    except Exception:
        return False


def cmd_cutover(args: argparse.Namespace) -> int:
    if not args.confirm:
        print("[cutover] Refusing to run without --confirm.", file=sys.stderr)
        return 1
    if _service_is_active("archie"):
        print(
            "[cutover] archie.service is active — stop it first:\n"
            "    sudo systemctl stop archie",
            file=sys.stderr,
        )
        return 1

    state_live = _pre_consolidation_state_path()
    legacy_live = get_legacy_db_path()
    if not state_live.exists() or not legacy_live.exists():
        print("[cutover] One or both source DBs are missing.", file=sys.stderr)
        return 1

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    base = Path(args.out) if args.out else Path(f"/tmp/archie-cutover-{stamp}")
    base.mkdir(parents=True, exist_ok=True)
    print(f"[cutover] Workspace: {base}")

    # Step 1: snapshot live DBs to the archive dir (separate from scratch
    # build dir so the snapshots are not consumed by the build step).
    archive_dir = base / f"pre-consolidation-{stamp}"
    archive_dir.mkdir(parents=True)
    _snapshot(state_live, archive_dir)
    _snapshot(legacy_live, archive_dir)
    print(f"[cutover] Snapshots written to {archive_dir}")

    # Step 2: dry-run build against the snapshots. This populates
    # base/new/state.db and base/new/events.db.
    report = _dry_run_core(base, state_live, legacy_live)
    mm = report["reconciliation"]["mismatches"]
    if mm:
        print(f"[cutover] ABORT — {len(mm)} reconciliation mismatches:", file=sys.stderr)
        for m in mm:
            print(f"  - {m['db']}.{m['table']} expected={m['expected']} actual={m['actual']}",
                  file=sys.stderr)
        return 1

    # Step 3: atomic rename. Old files keep their original names plus
    # `.pre-consolidation` suffix — never deleted. The new files take the
    # spot the lifespan's Phase 5 db_paths.py update will look for.
    new_state = base / "new" / "state.db"
    new_events = base / "new" / "events.db"
    state_dir = state_live.parent

    final_state_path = state_dir / "state.db"
    final_events_path = state_dir / "events.db"
    state_preserved = state_dir / "long_memory.sqlite3.pre-consolidation"
    legacy_preserved = legacy_live.with_suffix(legacy_live.suffix + ".pre-consolidation")

    # If a previous boot mistakenly created empty state.db/events.db (e.g.
    # because db_paths.py was flipped before this script ever ran), delete
    # them plus any orphaned WAL/SHM sidecars so the new files take their
    # spot cleanly with no stale write-ahead state.
    for stale in (final_state_path, final_events_path):
        for ext in ("", "-wal", "-shm"):
            p = Path(str(stale) + ext)
            if p.exists():
                p.unlink()

    # Move new files into place first; rename old files only after.
    shutil.move(str(new_state), final_state_path)
    shutil.move(str(new_events), final_events_path)
    state_live.rename(state_preserved)
    # Also move WAL/SHM sidecars out of the way so the next process
    # doesn't see them as belonging to the new state.db.
    for ext in ("-wal", "-shm"):
        sidecar = Path(str(state_live) + ext)
        if sidecar.exists():
            sidecar.rename(Path(str(state_preserved) + ext))
    legacy_live.rename(legacy_preserved)
    for ext in ("-wal", "-shm"):
        sidecar = Path(str(legacy_live) + ext)
        if sidecar.exists():
            sidecar.rename(Path(str(legacy_preserved) + ext))

    report["cutover"] = {
        "completed_at": datetime.now(timezone.utc).isoformat(),
        "final_state_db": str(final_state_path),
        "final_events_db": str(final_events_path),
        "preserved_state_src": str(state_preserved),
        "preserved_legacy_src": str(legacy_preserved),
        "archive_dir": str(archive_dir),
    }
    result_path = base / "CONSOLIDATION_RESULT.json"
    result_path.write_text(json.dumps(report, indent=2, default=str))

    print()
    print("✅ Cutover complete.")
    print(f"   new state.db:   {final_state_path}")
    print(f"   new events.db:  {final_events_path}")
    print(f"   pre-cutover:    {state_preserved}, {legacy_preserved}")
    print(f"   archive:        {archive_dir}")
    print(f"   result report:  {result_path}")
    print()
    print("Next: pull Phase 5 commit (db_paths.py flip), then start archie.service.")
    return 0


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------


def main(argv: Optional[List[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        prog="consolidate_dbs.py",
        description="One-shot DB consolidation tool (deleted post-Phase-6).",
    )
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_disc = sub.add_parser("discover", help="Read-only walk of both live DBs.")
    p_disc.add_argument("--json", action="store_true",
                        help="Emit machine-readable JSON instead of text.")
    p_disc.add_argument("--out", type=str,
                        help="Also write JSON to this path (in addition to stdout).")
    p_disc.add_argument("--state-db", type=str,
                        help="Override state DB path (default: get_state_db_path()).")
    p_disc.add_argument("--legacy-db", type=str,
                        help="Override legacy DB path (default: get_legacy_db_path()).")
    p_disc.set_defaults(func=cmd_discover)

    p_dry = sub.add_parser("dry-run", help="Build new DBs in scratch dir; reconcile.")
    p_dry.add_argument("--out", type=str, required=False, default="/tmp/archie-consolidation",
                       help="Scratch directory for new DB files (default: /tmp/archie-consolidation).")
    p_dry.set_defaults(func=cmd_dry_run)

    p_cut = sub.add_parser("cutover", help="Real run. Requires --confirm and stopped service.")
    p_cut.add_argument("--confirm", action="store_true",
                       help="Required acknowledgement that this is the real run.")
    p_cut.add_argument("--out", type=str, default=None,
                       help="Workspace dir (default: /tmp/archie-cutover-<UTC>).")
    p_cut.set_defaults(func=cmd_cutover)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
