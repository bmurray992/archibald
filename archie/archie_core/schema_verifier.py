"""Boot-time schema verifier — fails loudly on schema drift.

Reads the declared schema dicts from ``schema_declared.py`` (the *contract*)
and compares against the actual ``PRAGMA table_info`` of each live DB. Boot
fails with a readable diff on any mismatch — the desired failure mode, because
silent drift between code-expected and DB-actual schemas is exactly what
caused this whole consolidation work to be necessary.

Design choices:
- The declared schema is an **independent witness**, hand-written, not derived
  from migration files. This is deliberate: it makes "edit live schema by
  hand" detectable. The migrator authors schema; the verifier audits it.
- Only column *existence* is checked, not type or NOT NULL affinity. SQLite's
  type system is loose enough that comparing types creates false positives
  (e.g. ``BOOLEAN`` and ``INTEGER`` are interchangeable in storage). The most
  common drift mode — and the only one historically observed in Archie — is
  missing columns, which existence checks catch cleanly.
- *Extra* columns and tables (present in DB but not declared) are NOT errors.
  Tolerating extras lets us add tables in migrations before updating the
  declared dict, and supports legitimate side tables (FTS shadow tables,
  ``sqlite_*`` metadata, ``schema_migrations``).

Phase 2 wires this against the OLD DBs as a diagnostic. Phase 5 swaps the
declared dicts to describe state.db + events.db.
"""

from __future__ import annotations

import logging
import sqlite3
from pathlib import Path
from typing import Dict, List, Mapping, Optional, Union

logger = logging.getLogger(__name__)


# Type alias: {table_name: {column_name: type_hint}}
# The type_hint is informational only (preserved for future reference) — the
# verifier does not enforce types.
DeclaredSchema = Mapping[str, Mapping[str, str]]


class SchemaDriftError(RuntimeError):
    """Raised when actual DB schema diverges from the declared contract.

    The exception message is the full readable diff; it is printed to logs
    and surfaces in the systemd journal as the boot failure reason.
    """


def _actual_tables(conn: sqlite3.Connection) -> List[str]:
    """List of real tables (excludes virtual FTS shadow tables and sqlite_*)."""
    rows = conn.execute(
        "SELECT name FROM sqlite_master "
        "WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    ).fetchall()
    return [r[0] for r in rows]


def _actual_columns(conn: sqlite3.Connection, table: str) -> List[str]:
    rows = conn.execute(f"PRAGMA table_info({table})").fetchall()
    return [r[1] for r in rows]


def verify_schema(
    db_path: Union[str, Path],
    declared: DeclaredSchema,
    label: str = "",
) -> None:
    """Verify that ``db_path`` contains every declared table + column.

    Raises ``SchemaDriftError`` on any mismatch. The error message lists
    every missing table and missing column so an operator can read a single
    failure and know exactly what to fix.

    The ``label`` argument tags log/error output (e.g. ``"state-db"``).
    """
    db_path = Path(db_path)
    tag = f"[{label}] " if label else ""

    if not db_path.exists():
        # If the DB file doesn't exist yet, there is nothing to verify. The
        # migrator (run before the verifier in lifespan) is responsible for
        # creating it; if it failed to do so, that failure surfaces from the
        # migrator, not here.
        logger.info(f"{tag}Schema verifier: DB does not exist yet, skipping")
        return

    missing_tables: List[str] = []
    missing_columns: Dict[str, List[str]] = {}

    with sqlite3.connect(db_path) as conn:
        existing_tables = set(_actual_tables(conn))
        for table, declared_cols in declared.items():
            if table not in existing_tables:
                missing_tables.append(table)
                continue
            actual_cols = set(_actual_columns(conn, table))
            missing = [c for c in declared_cols if c not in actual_cols]
            if missing:
                missing_columns[table] = missing

    if not missing_tables and not missing_columns:
        logger.info(f"✅ {tag}Schema verifier: matches declared schema")
        return

    lines = [f"{tag}Schema drift detected — declared schema does not match {db_path}"]
    if missing_tables:
        lines.append("")
        lines.append("Missing tables:")
        for t in missing_tables:
            lines.append(f"  - {t}")
    if missing_columns:
        lines.append("")
        lines.append("Missing columns:")
        for t, cols in missing_columns.items():
            lines.append(f"  - {t}: {', '.join(cols)}")
    lines.append("")
    lines.append(
        "Resolve by either (a) adding a migration under "
        "archie_core/migrations/<store>/ to bring the live DB up to declared, "
        "or (b) updating archie_core/schema_declared.py if the declared "
        "contract itself is wrong. Do not ALTER the DB by hand — that is "
        "exactly the drift this verifier exists to prevent."
    )
    msg = "\n".join(lines)
    logger.error(msg)
    raise SchemaDriftError(msg)


def verify_all() -> None:
    """Convenience entry point used by the FastAPI lifespan.

    Imports ``schema_declared`` lazily so that the verifier module itself
    stays light to import (tests can import it without pulling in the full
    declared schema).
    """
    from archie_core.db_paths import get_events_db_path, get_state_db_path
    from archie_core.schema_declared import EVENTS_SCHEMA, STATE_SCHEMA

    verify_schema(get_state_db_path(), STATE_SCHEMA, label="state.db")  # noqa: db-path (label only)
    verify_schema(get_events_db_path(), EVENTS_SCHEMA, label="events.db")  # noqa: db-path (label only)
