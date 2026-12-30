"""
Database migration system for ArchieOS
Handles schema updates and data migrations safely
"""
import hashlib
import sqlite3
import json
import logging
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any

from archie_core.db_paths import get_events_db_path, get_state_db_path

logger = logging.getLogger(__name__)


class Migration:
    """Base migration class"""

    def __init__(self, version: str, description: str):
        self.version = version
        self.description = description
        self.timestamp = datetime.now()

    def up(self, cursor: sqlite3.Cursor):
        """Apply the migration"""
        raise NotImplementedError("Migration must implement up() method")

    def down(self, cursor: sqlite3.Cursor):
        """Rollback the migration (optional)"""
        raise NotImplementedError("Migration rollback not implemented")

    def validate(self, cursor: sqlite3.Cursor) -> bool:
        """Validate that migration was applied successfully"""
        return True


class SqlFileMigration(Migration):
    """Migration whose `up()` body is the contents of a .sql file.

    Version is the filename stem (e.g. ``001_initial_consolidation``); description
    is the first ``-- `` comment line if present, otherwise the stem itself. The
    file's contents are executed verbatim via ``cursor.executescript()`` — multi-
    statement scripts are supported.

    Optional sidecar: a ``.py`` file with the same stem next to the .sql exposing
    a ``post_apply(cursor)`` callable for data transforms beyond pure DDL. The
    sidecar runs after the .sql, within the same transaction.
    """

    def __init__(self, sql_path: Path):
        self.sql_path = sql_path
        text = sql_path.read_text(encoding="utf-8")
        self._sql = text
        self._checksum = hashlib.sha256(text.encode("utf-8")).hexdigest()
        version = sql_path.stem
        description = version
        for line in text.splitlines():
            stripped = line.strip()
            if stripped.startswith("-- "):
                description = stripped[3:].strip()
                break
            if stripped and not stripped.startswith("--"):
                break
        super().__init__(version, description)

        sidecar = sql_path.with_suffix(".py")
        self._sidecar = sidecar if sidecar.exists() else None

    @property
    def checksum(self) -> str:
        return self._checksum

    def up(self, cursor: sqlite3.Cursor):
        cursor.executescript(self._sql)
        if self._sidecar is not None:
            import importlib.util
            spec = importlib.util.spec_from_file_location(
                f"_migration_{self.version}", self._sidecar
            )
            if spec is None or spec.loader is None:
                raise RuntimeError(f"Could not load sidecar {self._sidecar}")
            module = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(module)
            post_apply = getattr(module, "post_apply", None)
            if post_apply is not None:
                post_apply(cursor)


class DatabaseMigrator:
    """
    Manages database schema migrations for ArchieOS
    """
    
    def __init__(self, db_path: str):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.migrations: List[Migration] = []
        self._init_migration_table()
    
    def _init_migration_table(self):
        """Create migrations tracking table if it doesn't exist"""
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    version TEXT UNIQUE NOT NULL,
                    description TEXT NOT NULL,
                    applied_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    checksum TEXT,
                    execution_time_ms INTEGER
                )
            """)
            
            # Index for fast lookups
            cursor.execute("""
                CREATE INDEX IF NOT EXISTS idx_migrations_version 
                ON schema_migrations(version)
            """)
            
            conn.commit()
    
    def add_migration(self, migration: Migration):
        """Add a migration to the list"""
        self.migrations.append(migration)
        # Sort by version for consistent ordering
        self.migrations.sort(key=lambda m: m.version)

    def load_directory(self, migrations_dir: Path) -> int:
        """Register every ``.sql`` file in ``migrations_dir`` as a SqlFileMigration.

        Files are loaded in lexical filename order (matching how `migrate()`
        will apply them). Missing directories are tolerated — Phase 2 wires
        empty dirs into the lifespan and that should boot cleanly.
        Returns the number of migrations added.
        """
        migrations_dir = Path(migrations_dir)
        if not migrations_dir.exists():
            return 0
        added = 0
        for sql_path in sorted(migrations_dir.glob("*.sql")):
            self.add_migration(SqlFileMigration(sql_path))
            added += 1
        return added
    
    def get_applied_migrations(self) -> List[str]:
        """Get list of applied migration versions"""
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT version FROM schema_migrations ORDER BY version")
            return [row[0] for row in cursor.fetchall()]
    
    def migrate(self) -> bool:
        """Apply all pending migrations"""
        applied = self.get_applied_migrations()
        pending = [m for m in self.migrations if m.version not in applied]
        
        if not pending:
            logger.info("📚 Database: No pending migrations")
            return True
        
        logger.info(f"📚 Database: Applying {len(pending)} migrations...")
        
        for migration in pending:
            if not self._apply_migration(migration):
                logger.error(f"❌ Migration {migration.version} failed")
                return False
        
        logger.info("✅ Database: All migrations applied successfully")
        return True
    
    def _apply_migration(self, migration: Migration) -> bool:
        """Apply a single migration"""
        start_time = datetime.now()
        
        try:
            with sqlite3.connect(self.db_path) as conn:
                # Enable foreign keys
                conn.execute("PRAGMA foreign_keys = ON")
                
                cursor = conn.cursor()
                
                # Begin transaction
                cursor.execute("BEGIN IMMEDIATE")
                
                logger.info(f"📝 Applying migration {migration.version}: {migration.description}")
                
                # Apply migration
                migration.up(cursor)
                
                # Validate migration
                if not migration.validate(cursor):
                    raise Exception("Migration validation failed")
                
                # Record migration
                execution_time = int((datetime.now() - start_time).total_seconds() * 1000)
                cursor.execute("""
                    INSERT INTO schema_migrations (version, description, execution_time_ms)
                    VALUES (?, ?, ?)
                """, (migration.version, migration.description, execution_time))
                
                # Commit transaction
                conn.commit()
                
                logger.info(f"✅ Migration {migration.version} completed in {execution_time}ms")
                return True
                
        except Exception as e:
            logger.error(f"❌ Migration {migration.version} failed: {e}")
            return False
    
    def get_migration_status(self) -> Dict[str, Any]:
        """Get current migration status"""
        applied = self.get_applied_migrations()
        pending = [m.version for m in self.migrations if m.version not in applied]
        
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            cursor.execute("""
                SELECT COUNT(*) as total_applied,
                       MAX(applied_at) as last_migration
                FROM schema_migrations
            """)
            stats = cursor.fetchone()
        
        return {
            "total_migrations": len(self.migrations),
            "applied_count": len(applied),
            "pending_count": len(pending),
            "applied_migrations": applied,
            "pending_migrations": pending,
            "last_migration": stats[1] if stats[1] else None
        }


# ---------------------------------------------------------------------------
# Per-DB migrator factories.
#
# Migration directories live under archie_core/migrations/<state|events>/
# and are loaded in lexical .sql filename order. Adding a column = adding a
# new NNN_*.sql file; the lifespan applies any pending migrations at boot
# before the schema verifier runs. See archie/docs/db-consolidation-runbook.md.
# ---------------------------------------------------------------------------

_MIGRATIONS_ROOT = Path(__file__).resolve().parent / "migrations"


def get_state_migrator() -> DatabaseMigrator:
    """Migrator for the state database (state.db)."""
    migrator = DatabaseMigrator(str(get_state_db_path()))
    migrator.load_directory(_MIGRATIONS_ROOT / "state")
    return migrator


def get_events_migrator() -> DatabaseMigrator:
    """Migrator for the events database (events.db).

    Holds append-mostly tables: audit_log (with the Security Center column
    set), pruning_history, security_notifications. Migrations live under
    archie_core/migrations/events/ and are loaded in lexical filename order.
    """
    migrator = DatabaseMigrator(str(get_events_db_path()))
    migrator.load_directory(_MIGRATIONS_ROOT / "events")
    return migrator