"""Unit tests for schema_verifier and the SqlFileMigration loader.

These tests exercise the Phase 2 DB-consolidation infrastructure against
ephemeral SQLite files — they do not touch the real Archie databases. They
verify that the verifier's pass/fail semantics behave as designed:

- Missing tables fail with a readable diff
- Missing columns fail with a readable diff
- Extra tables/columns are tolerated (forward-compat with migrations)
- A missing DB file is treated as "nothing to verify" (migrator's job to create)

And that the SqlFileMigration loader picks up .sql files in lexical order.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest

from archie_core.database_migrator import DatabaseMigrator, SqlFileMigration
from archie_core.schema_verifier import SchemaDriftError, verify_schema


# ---------------------------------------------------------------------------
# verify_schema
# ---------------------------------------------------------------------------


def _make_db(path: Path, ddl: str) -> None:
    with sqlite3.connect(path) as conn:
        conn.executescript(ddl)


def test_verify_passes_when_declared_matches(tmp_path: Path) -> None:
    db = tmp_path / "t.db"
    _make_db(db, "CREATE TABLE widgets (id INTEGER PRIMARY KEY, name TEXT, qty INTEGER);")
    declared = {"widgets": {"id": "INTEGER", "name": "TEXT", "qty": "INTEGER"}}
    verify_schema(db, declared, label="t.db")  # no raise


def test_verify_tolerates_extra_columns_and_tables(tmp_path: Path) -> None:
    db = tmp_path / "t.db"
    _make_db(
        db,
        """
        CREATE TABLE widgets (id INTEGER, name TEXT, qty INTEGER, color TEXT);
        CREATE TABLE gadgets (id INTEGER);
        """,
    )
    # Declared subset of widgets, and no mention of gadgets — both fine.
    declared = {"widgets": {"id": "INTEGER", "name": "TEXT"}}
    verify_schema(db, declared)


def test_verify_fails_on_missing_table(tmp_path: Path) -> None:
    db = tmp_path / "t.db"
    _make_db(db, "CREATE TABLE widgets (id INTEGER);")
    declared = {"widgets": {"id": "INTEGER"}, "gadgets": {"id": "INTEGER"}}
    with pytest.raises(SchemaDriftError) as exc:
        verify_schema(db, declared, label="t.db")
    assert "gadgets" in str(exc.value)
    assert "Missing tables" in str(exc.value)


def test_verify_fails_on_missing_column(tmp_path: Path) -> None:
    db = tmp_path / "t.db"
    _make_db(db, "CREATE TABLE widgets (id INTEGER);")
    declared = {"widgets": {"id": "INTEGER", "name": "TEXT"}}
    with pytest.raises(SchemaDriftError) as exc:
        verify_schema(db, declared)
    assert "Missing columns" in str(exc.value)
    assert "name" in str(exc.value)


def test_verify_silently_skips_when_db_missing(tmp_path: Path) -> None:
    # The migrator's job is to create the file; verify_schema only audits.
    verify_schema(tmp_path / "does_not_exist.db", {"x": {"y": "INT"}})


# ---------------------------------------------------------------------------
# SqlFileMigration + DatabaseMigrator.load_directory
# ---------------------------------------------------------------------------


def test_sql_file_migration_runs_against_db(tmp_path: Path) -> None:
    sql = tmp_path / "001_init.sql"
    sql.write_text("-- create widgets table\nCREATE TABLE widgets (id INTEGER PRIMARY KEY);\n")

    db = tmp_path / "t.db"
    migrator = DatabaseMigrator(str(db))
    migrator.add_migration(SqlFileMigration(sql))
    assert migrator.migrate() is True

    with sqlite3.connect(db) as conn:
        rows = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='widgets'"
        ).fetchall()
    assert rows == [("widgets",)]


def test_sql_file_migration_extracts_description(tmp_path: Path) -> None:
    sql = tmp_path / "042_thing.sql"
    sql.write_text("-- short human description\nCREATE TABLE t (id INT);")
    mig = SqlFileMigration(sql)
    assert mig.version == "042_thing"
    assert mig.description == "short human description"


def test_load_directory_loads_in_lexical_order(tmp_path: Path) -> None:
    (tmp_path / "002_b.sql").write_text("CREATE TABLE b (id INT);")
    (tmp_path / "001_a.sql").write_text("CREATE TABLE a (id INT);")

    db = tmp_path / "t.db"
    migrator = DatabaseMigrator(str(db))
    count = migrator.load_directory(tmp_path)
    assert count == 2
    assert [m.version for m in migrator.migrations] == ["001_a", "002_b"]


def test_load_directory_missing_returns_zero(tmp_path: Path) -> None:
    db = tmp_path / "t.db"
    migrator = DatabaseMigrator(str(db))
    assert migrator.load_directory(tmp_path / "nope") == 0


def test_load_directory_empty_is_no_op(tmp_path: Path) -> None:
    db = tmp_path / "t.db"
    migrator = DatabaseMigrator(str(db))
    assert migrator.load_directory(tmp_path) == 0
    assert migrator.migrate() is True  # no pending → success
