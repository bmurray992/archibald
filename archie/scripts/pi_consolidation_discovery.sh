#!/usr/bin/env bash
#
# pi_consolidation_discovery.sh
#
# Collect everything needed to author archie_core/migrations/{state,legacy}/
# 001_initial_consolidation.sql against the LIVE Pi databases. Read-only —
# does not touch the running service, does not write to either DB, does not
# restart anything.
#
# Run on the Pi:
#     bash archie/scripts/pi_consolidation_discovery.sh
#
# Output: /tmp/archie-discovery-<UTC>.tar.gz  (and the unpacked directory).
# Bring that tarball back to the dev machine and the 001 migrations + the
# updated schema_declared.py can be authored from its contents.
#
# The script is idempotent — re-run it freely. Each run gets its own UTC-
# stamped output directory.

set -euo pipefail

# ---------------------------------------------------------------------------
# Locate archie/ and source .env
# ---------------------------------------------------------------------------

# Resolve to archie/ regardless of where this script is invoked from.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ARCHIE_HOME="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ARCHIE_HOME"

if [ -f "$ARCHIE_HOME/.env" ]; then
    # shellcheck disable=SC1091
    set -a; . "$ARCHIE_HOME/.env"; set +a
fi
: "${ARCHIE_DATA_ROOT:=$ARCHIE_HOME/storage}"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_DIR="/tmp/archie-discovery-$STAMP"
mkdir -p "$OUT_DIR"

# Pick a python: prefer the venv, fall back to system.
if [ -x "$ARCHIE_HOME/.venv/bin/python3" ]; then
    PY="$ARCHIE_HOME/.venv/bin/python3"
else
    PY="$(command -v python3)"
fi

# DB paths — let db_paths.py resolve them so this script tracks the accessor
# contract (the same one tests/test_no_inline_db_paths.py enforces).
STATE_DB="$($PY -c 'from scripts.consolidate_dbs import _pre_consolidation_state_path; print(_pre_consolidation_state_path())')"
LEGACY_DB="$($PY -c 'from scripts.consolidate_dbs import get_legacy_db_path; print(get_legacy_db_path())')"

echo "📂 archie home:     $ARCHIE_HOME"
echo "📂 data root:       $ARCHIE_DATA_ROOT"
echo "📂 state db:        $STATE_DB"
echo "📂 legacy db:       $LEGACY_DB"
echo "📂 output dir:      $OUT_DIR"
echo

# ---------------------------------------------------------------------------
# Section 1 — environment & service status
# ---------------------------------------------------------------------------

{
    echo "=== generated $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="
    echo
    echo "=== uname ==="
    uname -a
    echo
    echo "=== disk free ==="
    df -h "$ARCHIE_HOME" "$ARCHIE_DATA_ROOT" 2>&1 | sort -u
    echo
    echo "=== archie.service status ==="
    systemctl is-active archie 2>&1 || true
    systemctl status archie --no-pager 2>&1 | head -40 || true
    echo
    echo "=== file metadata ==="
    for f in "$STATE_DB" "$LEGACY_DB"; do
        if [ -f "$f" ]; then
            ls -la "$f"
            ls -la "${f}-wal" 2>/dev/null || true
            ls -la "${f}-shm" 2>/dev/null || true
        else
            echo "(missing) $f"
        fi
    done
    echo
    echo "=== .env (secrets scrubbed) ==="
    if [ -f "$ARCHIE_HOME/.env" ]; then
        sed -E 's/(SECRET|TOKEN|PASSWORD|KEY)=.*/\1=<redacted>/' "$ARCHIE_HOME/.env"
    else
        echo "(no .env)"
    fi
} > "$OUT_DIR/01_system_status.txt" 2>&1

echo "✅ 01_system_status.txt"

# ---------------------------------------------------------------------------
# Section 2 — discover (JSON + human text) via the python tool
# ---------------------------------------------------------------------------

# JSON: machine-parseable (drives 001 migration authoring + schema_declared updates).
"$PY" scripts/consolidate_dbs.py discover --json \
      --out "$OUT_DIR/02_discover.json" \
      > /dev/null \
    || echo "⚠️  discover --json exited non-zero (continuing)"

# Human-readable text in parallel.
"$PY" scripts/consolidate_dbs.py discover \
      > "$OUT_DIR/02_discover.txt" 2>&1 \
    || echo "⚠️  discover (text) exited non-zero (continuing)"

echo "✅ 02_discover.{json,txt}"

# ---------------------------------------------------------------------------
# Section 3 — full schema dump via sqlite3 .schema
# Independent witness alongside discover's CREATE statements. If discover's
# output and .schema disagree, we want to see it.
# ---------------------------------------------------------------------------

dump_schema() {
    local db="$1" out="$2"
    if [ ! -f "$db" ]; then
        echo "(missing) $db" > "$out"
        return
    fi
    {
        echo "=== .schema $db ==="
        sqlite3 "$db" ".schema" 2>&1 || true
        echo
        echo "=== sqlite_master rows ==="
        sqlite3 "$db" \
            "SELECT type, name, tbl_name, rootpage FROM sqlite_master ORDER BY type, name" 2>&1 || true
    } > "$out"
}

dump_schema "$STATE_DB"  "$OUT_DIR/03_state_schema.txt"
dump_schema "$LEGACY_DB" "$OUT_DIR/03_legacy_schema.txt"
echo "✅ 03_*_schema.txt"

# ---------------------------------------------------------------------------
# Section 4 — sample rows per table (first 5 + last 5 by rowid where possible)
# Useful for sanity-checking the row-copy reconciliation in dry-run.
# ---------------------------------------------------------------------------

dump_samples() {
    local db="$1" out="$2"
    if [ ! -f "$db" ]; then
        echo "(missing) $db" > "$out"
        return
    fi
    : > "$out"
    while IFS= read -r table; do
        # Skip FTS shadow tables (_data, _config, _docsize, _idx, _content)
        # and the synced _fts virtual entries themselves — their rows are
        # rebuilt at consolidation, not copied.
        case "$table" in
            sqlite_*) continue ;;
            *_fts|*_fts_*|*_data|*_config|*_idx|*_docsize|*_content) continue ;;
        esac
        {
            echo "===== $table ====="
            echo "-- row count --"
            sqlite3 "$db" "SELECT COUNT(*) FROM \"$table\"" 2>&1 || true
            echo "-- first 5 --"
            sqlite3 -header -column "$db" \
                "SELECT * FROM \"$table\" ORDER BY rowid LIMIT 5" 2>&1 || true
            echo "-- last 5 --"
            sqlite3 -header -column "$db" \
                "SELECT * FROM \"$table\" ORDER BY rowid DESC LIMIT 5" 2>&1 || true
            echo
        } >> "$out"
    done < <(sqlite3 "$db" \
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
}

dump_samples "$STATE_DB"  "$OUT_DIR/04_state_samples.txt"
dump_samples "$LEGACY_DB" "$OUT_DIR/04_legacy_samples.txt"
echo "✅ 04_*_samples.txt"

# ---------------------------------------------------------------------------
# Section 5 — schema verifier output (Phase 2 diagnostic value)
# Runs the same verifier the lifespan uses. If declared and actual diverge,
# the readable diff is the actionable fix list.
# ---------------------------------------------------------------------------

{
    echo "=== schema_verifier.verify_all() against live DBs ==="
    "$PY" -c '
import sys, traceback
try:
    from archie_core.schema_verifier import verify_all, SchemaDriftError
    verify_all()
    print("OK — declared schema matches both DBs.")
except SchemaDriftError as e:
    print("DRIFT DETECTED:")
    print(str(e))
    sys.exit(0)  # we want the diff captured, not the script aborting
except Exception:
    traceback.print_exc()
    sys.exit(0)
' 2>&1
} > "$OUT_DIR/05_schema_verifier.txt"
echo "✅ 05_schema_verifier.txt"

# ---------------------------------------------------------------------------
# Section 6 — recent journal entries (helps diagnose Phase-2 boot drift)
# ---------------------------------------------------------------------------

journalctl -u archie --since "1 hour ago" --no-pager \
    > "$OUT_DIR/06_journal_recent.txt" 2>&1 \
    || echo "⚠️  journalctl not available (continuing)"
echo "✅ 06_journal_recent.txt"

# ---------------------------------------------------------------------------
# Section 7 — git state (so the report ties to a specific code revision)
# ---------------------------------------------------------------------------

{
    echo "=== HEAD ==="
    git -C "$ARCHIE_HOME" log -1 --format="%H %ci  %s" 2>&1 || true
    echo
    echo "=== git status ==="
    git -C "$ARCHIE_HOME" status --short 2>&1 || true
    echo
    echo "=== rev count ahead/behind origin/main ==="
    git -C "$ARCHIE_HOME" rev-list --left-right --count main...origin/main 2>&1 || true
} > "$OUT_DIR/07_git_state.txt"
echo "✅ 07_git_state.txt"

# ---------------------------------------------------------------------------
# Bundle
# ---------------------------------------------------------------------------

TARBALL="${OUT_DIR}.tar.gz"
tar -czf "$TARBALL" -C "$(dirname "$OUT_DIR")" "$(basename "$OUT_DIR")"
echo
echo "📦 Bundle: $TARBALL"
echo "📂 Unpacked: $OUT_DIR"
echo
echo "Next step on dev machine:"
echo "    scp pi:$TARBALL ./"
echo "    tar -xzf $(basename "$TARBALL")"
echo
echo "Then point Claude at the unpacked directory; everything needed to"
echo "author 001_initial_consolidation_*.sql + refine schema_declared.py"
echo "is inside."
