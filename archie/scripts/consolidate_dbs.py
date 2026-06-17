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

from archie_core.db_paths import get_legacy_db_path, get_state_db_path  # noqa: E402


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
    state_path = Path(args.state_db) if args.state_db else get_state_db_path()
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
# dry-run  (skeleton — full impl deferred until discover output is in hand)
# ---------------------------------------------------------------------------


def cmd_dry_run(args: argparse.Namespace) -> int:
    print(
        "[dry-run] Not yet implemented. Authoring waits on:\n"
        "  1. discover output from the live Pi DBs (run on Pi)\n"
        "  2. archie_core/migrations/state/001_initial_consolidation.sql\n"
        "  3. archie_core/migrations/legacy → state/events table split\n"
        "Until those exist, dry-run has nothing to validate.",
        file=sys.stderr,
    )
    return 1


# ---------------------------------------------------------------------------
# cutover  (skeleton — same gating)
# ---------------------------------------------------------------------------


def _service_is_active(name: str = "archie") -> bool:
    """True iff systemctl reports the service as 'active'.

    Returns False on any error (systemctl missing, not-root, not-systemd) —
    that conservative default protects against a stale process holding the
    DB during cutover.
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
    print(
        "[cutover] Not yet implemented. Requires:\n"
        "  - Validated dry-run reconciliation passing on the Pi\n"
        "  - 001_initial_consolidation_*.sql authored against discover output\n"
        "Until those exist, cutover has nothing to execute.",
        file=sys.stderr,
    )
    return 1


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
    p_cut.set_defaults(func=cmd_cutover)

    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
