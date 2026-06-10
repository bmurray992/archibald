"""
ArchieOS Database Module - SQLite with unified entities schema
"""
import sqlite3
import time
import json
import logging
from pathlib import Path
from typing import Optional, Dict, Any, List, Tuple
from contextlib import contextmanager
from datetime import datetime

from archie_core.db_paths import get_state_db_path

logger = logging.getLogger(__name__)

CURRENT_SCHEMA_VERSION = 2


def _json_default(obj):
    """JSON encoder default for non-standard types (datetime, set, etc.)."""
    if isinstance(obj, datetime):
        return obj.isoformat()
    if isinstance(obj, (set, frozenset)):
        return list(obj)
    raise TypeError(f"Object of type {obj.__class__.__name__} is not JSON serializable")


def _dumps(value: Any) -> str:
    """JSON dumps that tolerates datetimes inside entity payloads."""
    return json.dumps(value, default=_json_default)


class SearchResults(list):
    """List-like search result with pagination metadata."""
    def __init__(self, items: List[Dict[str, Any]], total_count: int, has_more: bool):
        super().__init__(items)
        self.results = items
        self.total_count = total_count
        self.has_more = has_more

class Database:
    """Database connection and operations manager"""
    
    def __init__(self, data_root: Optional[str] = None):
        # Single code path: accessor handles both env-default and explicit
        # override. data_root is preserved on the instance because
        # _ensure_directories uses it for sibling dirs (media_vault,
        # thumbnails, indexes, snapshots).
        self.db_path = get_state_db_path(data_root)
        self.data_root = self.db_path.parent.parent
        self._ensure_directories()
        self._connection = None

    def get_db_path(self) -> Path:
        """Get the database file path"""
        return get_state_db_path(self.data_root)
    
    def _ensure_directories(self):
        """Ensure required directories exist"""
        db_dir = self.db_path.parent
        db_dir.mkdir(parents=True, exist_ok=True)
        
        # Create other required directories
        for subdir in ["media_vault", "thumbnails", "indexes", "snapshots"]:
            (self.data_root / subdir).mkdir(parents=True, exist_ok=True)
    
    @property
    def connection(self) -> sqlite3.Connection:
        """Get or create database connection"""
        if self._connection is None:
            self._connection = sqlite3.connect(
                str(self.db_path),
                isolation_level=None  # Autocommit mode
            )
            self._connection.row_factory = sqlite3.Row
            self._connection.execute("PRAGMA journal_mode=WAL")
            self._connection.execute("PRAGMA foreign_keys=ON")
            
        return self._connection
    
    @contextmanager
    def transaction(self):
        """Context manager for database transactions"""
        conn = self.connection
        try:
            conn.execute("BEGIN")
            yield conn
            conn.execute("COMMIT")
        except Exception:
            conn.execute("ROLLBACK")
            raise
    
    def initialize(self) -> bool:
        """Initialize database with schema"""
        try:
            current_version = self._get_schema_version()
            
            if current_version < CURRENT_SCHEMA_VERSION:
                logger.info(f"Database schema version {current_version}, migrating to {CURRENT_SCHEMA_VERSION}")
                self._migrate_schema(current_version)
            else:
                logger.info(f"Database schema up to date (version {current_version})")
            
            return True
            
        except Exception as e:
            logger.error(f"Failed to initialize database: {e}")
            return False
    
    def _get_schema_version(self) -> int:
        """Get current schema version"""
        try:
            # Try settings table first
            cur = self.connection.execute(
                "SELECT value FROM settings WHERE key = 'schema_version'"
            )
            row = cur.fetchone()
            if row:
                return int(row['value'])
            
            # Try meta table (legacy)
            cur = self.connection.execute(
                "SELECT value FROM meta WHERE key = 'schema_version'"
            )
            row = cur.fetchone()
            if row:
                return int(row['value'])
                
        except sqlite3.OperationalError:
            # Tables don't exist yet
            pass
        
        return 0
    
    def _migrate_schema(self, from_version: int):
        """Run migrations to bring schema up to date"""
        if from_version == 0:
            # Fresh install - create schema directly
            self._create_schema()
            self._set_schema_version(CURRENT_SCHEMA_VERSION)
        else:
            for version in range(from_version + 1, CURRENT_SCHEMA_VERSION + 1):
                if version == 2:
                    self._migrate_to_v2()
                # Future migrations would be added with additional clauses
                logger.info(f"Database migrated to schema version {version}")
                self._set_schema_version(version)
    
    def _create_schema(self):
        """Create the database schema from scratch"""
        self.connection.executescript("""
        -- Core entities table
        CREATE TABLE IF NOT EXISTS entities (
            id TEXT PRIMARY KEY,
            type TEXT NOT NULL,
            payload TEXT NOT NULL,  -- JSON
            created INTEGER NOT NULL,
            updated INTEGER NOT NULL,
            occurred_at INTEGER, -- when the event actually happened
            plugin_name TEXT,
            domain TEXT,
            metadata TEXT,  -- JSON metadata
            tags TEXT,  -- JSON array
            assistant_id TEXT DEFAULT 'archie',
            sensitive BOOLEAN DEFAULT FALSE,
            archived BOOLEAN DEFAULT FALSE
        );
        
        -- Entity relationships
        CREATE TABLE IF NOT EXISTS links (
            src TEXT NOT NULL,
            dst TEXT NOT NULL,
            type TEXT NOT NULL,
            created INTEGER NOT NULL,
            metadata TEXT,  -- JSON
            PRIMARY KEY (src, dst, type)
        );
        
        -- Full-text search on entities
        CREATE VIRTUAL TABLE IF NOT EXISTS fts_entities USING fts5(
            id UNINDEXED,
            type UNINDEXED,
            text,
            content='',
            tokenize='porter'
        );
        
        -- Device registry
        CREATE TABLE IF NOT EXISTS devices (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            public_key TEXT NOT NULL,
            capabilities TEXT NOT NULL,  -- JSON array
            last_seen INTEGER,
            device_type TEXT,
            os_version TEXT,
            app_version TEXT,
            ip_address TEXT,
            council_member TEXT
        );
        
        -- Files table (existing, enhanced)
        CREATE TABLE IF NOT EXISTS files (
            id TEXT PRIMARY KEY,
            hash TEXT NOT NULL,
            path TEXT NOT NULL,
            size INTEGER NOT NULL,
            created INTEGER NOT NULL,
            tags TEXT,  -- JSON array
            meta TEXT  -- JSON metadata
        );
        
        -- Background jobs
        CREATE TABLE IF NOT EXISTS jobs (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            status TEXT NOT NULL,
            last_run INTEGER,
            next_run INTEGER,
            payload TEXT,  -- JSON
            retries INTEGER DEFAULT 0,
            rrule TEXT,
            max_retries INTEGER DEFAULT 3,
            timeout_seconds INTEGER DEFAULT 300,
            error_message TEXT,
            result TEXT  -- JSON
        );
        
        -- Settings
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT
        );
        
        -- Council members
        CREATE TABLE IF NOT EXISTS council_members (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            role TEXT NOT NULL,
            capabilities TEXT NOT NULL,  -- JSON array
            endpoint_url TEXT,
            public_key TEXT NOT NULL,
            status TEXT DEFAULT 'active',
            joined_at INTEGER NOT NULL
        );
        
        -- Council meetings
        CREATE TABLE IF NOT EXISTS council_meetings (
            id TEXT PRIMARY KEY,
            summoner TEXT NOT NULL,
            topic TEXT NOT NULL,
            participants TEXT NOT NULL,  -- JSON array
            status TEXT NOT NULL,
            created_at INTEGER NOT NULL,
            completed_at INTEGER,
            context TEXT,  -- JSON
            deliberations TEXT,  -- JSON array
            draft_response TEXT,
            final_response TEXT
        );
        
        -- Audit log (existing, for compatibility)
        CREATE TABLE IF NOT EXISTS audit_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            assistant_id TEXT,
            action TEXT NOT NULL,
            resource TEXT,
            ip_address TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL,
            details TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        
        -- Create indexes
        CREATE INDEX IF NOT EXISTS idx_entities_type ON entities(type);
        CREATE INDEX IF NOT EXISTS idx_entities_created ON entities(created);
        CREATE INDEX IF NOT EXISTS idx_entities_occurred ON entities(occurred_at);
        CREATE INDEX IF NOT EXISTS idx_entities_plugin ON entities(plugin_name);
        CREATE INDEX IF NOT EXISTS idx_entities_domain ON entities(domain);
        CREATE INDEX IF NOT EXISTS idx_entities_plugin_occurred ON entities(plugin_name, occurred_at);
        CREATE INDEX IF NOT EXISTS idx_entities_assistant ON entities(assistant_id);
        CREATE INDEX IF NOT EXISTS idx_entities_archived ON entities(archived);
        CREATE INDEX IF NOT EXISTS idx_links_src ON links(src);
        CREATE INDEX IF NOT EXISTS idx_links_dst ON links(dst);
        CREATE INDEX IF NOT EXISTS idx_files_hash ON files(hash);
        CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
        CREATE INDEX IF NOT EXISTS idx_jobs_next_run ON jobs(next_run);
        CREATE INDEX IF NOT EXISTS idx_devices_council ON devices(council_member);
        
        -- Create triggers to sync FTS
        CREATE TRIGGER IF NOT EXISTS entities_ai AFTER INSERT ON entities
        BEGIN
            INSERT INTO fts_entities (id, type, text)
            SELECT NEW.id, NEW.type, json_extract(NEW.payload, '$.content') || ' ' || 
                   COALESCE(json_extract(NEW.payload, '$.title'), '') || ' ' ||
                   COALESCE(json_extract(NEW.payload, '$.snippet'), '') || ' ' ||
                   COALESCE(json_extract(NEW.payload, '$.subject'), '') || ' ' ||
                   COALESCE(NEW.plugin_name, '') || ' ' ||
                   COALESCE(NEW.domain, '') || ' ' ||
                   COALESCE(NEW.metadata, '');
        END;
        
        CREATE TRIGGER IF NOT EXISTS entities_ad AFTER DELETE ON entities
        BEGIN
            DELETE FROM fts_entities WHERE id = OLD.id;
        END;
        
        CREATE TRIGGER IF NOT EXISTS entities_au AFTER UPDATE ON entities
        BEGIN
            DELETE FROM fts_entities WHERE id = OLD.id;
            INSERT INTO fts_entities (id, type, text)
            SELECT NEW.id, NEW.type, json_extract(NEW.payload, '$.content') || ' ' || 
                   COALESCE(json_extract(NEW.payload, '$.title'), '') || ' ' ||
                   COALESCE(json_extract(NEW.payload, '$.snippet'), '') || ' ' ||
                   COALESCE(json_extract(NEW.payload, '$.subject'), '') || ' ' ||
                   COALESCE(NEW.plugin_name, '') || ' ' ||
                   COALESCE(NEW.domain, '') || ' ' ||
                   COALESCE(NEW.metadata, '');
        END;
        """)
        
        logger.info("Database schema created successfully")

    def _migrate_to_v2(self):
        """Add plugin/domain/metadata/occurred_at columns and indexes"""
        try:
            with self.transaction() as conn:
                conn.execute("ALTER TABLE entities ADD COLUMN occurred_at INTEGER")
        except Exception:
            pass
        try:
            with self.transaction() as conn:
                conn.execute("ALTER TABLE entities ADD COLUMN plugin_name TEXT")
        except Exception:
            pass
        try:
            with self.transaction() as conn:
                conn.execute("ALTER TABLE entities ADD COLUMN domain TEXT")
        except Exception:
            pass
        try:
            with self.transaction() as conn:
                conn.execute("ALTER TABLE entities ADD COLUMN metadata TEXT")
        except Exception:
            pass

        # Backfill occurred_at with created when missing
        try:
            with self.transaction() as conn:
                conn.execute("UPDATE entities SET occurred_at = created WHERE occurred_at IS NULL")
        except Exception as e:
            logger.warning(f"Migration v2 backfill failed: {e}")

        # Create indexes idempotently
        self.connection.execute("CREATE INDEX IF NOT EXISTS idx_entities_occurred ON entities(occurred_at)")
        self.connection.execute("CREATE INDEX IF NOT EXISTS idx_entities_plugin ON entities(plugin_name)")
        self.connection.execute("CREATE INDEX IF NOT EXISTS idx_entities_domain ON entities(domain)")
        self.connection.execute("CREATE INDEX IF NOT EXISTS idx_entities_plugin_occurred ON entities(plugin_name, occurred_at)")

        # Refresh FTS triggers to include new fields
        try:
            self.connection.executescript("""
                DROP TRIGGER IF EXISTS entities_ai;
                DROP TRIGGER IF EXISTS entities_au;

                CREATE TRIGGER IF NOT EXISTS entities_ai AFTER INSERT ON entities
                BEGIN
                    INSERT INTO fts_entities (id, type, text)
                    SELECT NEW.id, NEW.type, json_extract(NEW.payload, '$.content') || ' ' || 
                        COALESCE(json_extract(NEW.payload, '$.title'), '') || ' ' ||
                        COALESCE(json_extract(NEW.payload, '$.snippet'), '') || ' ' ||
                        COALESCE(json_extract(NEW.payload, '$.subject'), '') || ' ' ||
                        COALESCE(NEW.plugin_name, '') || ' ' ||
                        COALESCE(NEW.domain, '') || ' ' ||
                        COALESCE(NEW.metadata, '');
                END;

                CREATE TRIGGER IF NOT EXISTS entities_au AFTER UPDATE ON entities
                BEGIN
                    DELETE FROM fts_entities WHERE id = OLD.id;
                    INSERT INTO fts_entities (id, type, text)
                    SELECT NEW.id, NEW.type, json_extract(NEW.payload, '$.content') || ' ' || 
                        COALESCE(json_extract(NEW.payload, '$.title'), '') || ' ' ||
                        COALESCE(json_extract(NEW.payload, '$.snippet'), '') || ' ' ||
                        COALESCE(json_extract(NEW.payload, '$.subject'), '') || ' ' ||
                        COALESCE(NEW.plugin_name, '') || ' ' ||
                        COALESCE(NEW.domain, '') || ' ' ||
                        COALESCE(NEW.metadata, '');
                END;
            """)
        except Exception as e:
            logger.warning(f"Could not refresh FTS triggers during migration: {e}")

        logger.info("Schema migration v2 applied")
    
    def _set_schema_version(self, version: int):
        """Update schema version"""
        self.connection.execute(
            "INSERT OR REPLACE INTO settings (key, value) VALUES ('schema_version', ?)",
            (str(version),)
        )
    
    # Entity operations
    
    def insert_entity(self, entity: Dict[str, Any]) -> str:
        """Insert a new entity"""
        metadata_json = _dumps(entity.get('metadata')) if entity.get('metadata') is not None else None
        # `created`/`updated` may arrive as datetime; convert to unix int.
        created_val = entity.get('created', int(time.time()))
        if isinstance(created_val, datetime):
            created_val = int(created_val.timestamp())
        updated_val = entity.get('updated', int(time.time()))
        if isinstance(updated_val, datetime):
            updated_val = int(updated_val.timestamp())
        occurred_val = entity.get('occurred_at')
        if isinstance(occurred_val, datetime):
            occurred_val = int(occurred_val.timestamp())
        with self.transaction() as conn:
            conn.execute("""
                INSERT INTO entities (id, type, payload, created, updated, occurred_at,
                                    plugin_name, domain, metadata,
                                    tags, assistant_id, sensitive, archived)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                entity['id'],
                entity['type'],
                _dumps(entity['payload']),
                created_val,
                updated_val,
                occurred_val,
                entity.get('plugin_name'),
                entity.get('domain'),
                metadata_json,
                _dumps(entity.get('tags', [])),
                entity.get('assistant_id', 'archie'),
                entity.get('sensitive', False),
                entity.get('archived', False)
            ))

        return entity['id']
    
    def update_entity(self, entity_id: str, updates: Dict[str, Any]) -> bool:
        """Update an existing entity"""
        with self.transaction() as conn:
            # Get current entity
            cur = conn.execute(
                "SELECT payload FROM entities WHERE id = ?",
                (entity_id,)
            )
            row = cur.fetchone()
            if not row:
                return False
            
            # Update payload
            payload = json.loads(row['payload'])
            payload.update(updates.get('payload', {}))

            set_clauses = [
                "payload = ?",
                "updated = ?",
                "tags = ?",
                "occurred_at = ?",
                "plugin_name = ?",
                "domain = ?",
                "metadata = ?"
            ]
            occurred_val = updates.get('occurred_at')
            if isinstance(occurred_val, datetime):
                occurred_val = int(occurred_val.timestamp())
            params = [
                _dumps(payload),
                int(time.time()),
                _dumps(updates.get('tags', [])),
                occurred_val,
                updates.get('plugin_name'),
                updates.get('domain'),
                _dumps(updates.get('metadata')) if updates.get('metadata') is not None else None
            ]
            
            conn.execute(
                f"UPDATE entities SET {', '.join(set_clauses)} WHERE id = ?",
                params + [entity_id]
            )
        
        return True
    
    def get_entity(self, entity_id: str) -> Optional[Dict[str, Any]]:
        """Get a single entity by ID"""
        cur = self.connection.execute(
            "SELECT * FROM entities WHERE id = ?",
            (entity_id,)
        )
        row = cur.fetchone()
        
        if row:
            return {
                'id': row['id'],
                'type': row['type'],
                'payload': json.loads(row['payload']),
                'created': row['created'],
                'updated': row['updated'],
                'occurred_at': row['occurred_at'],
                'plugin_name': row['plugin_name'],
                'domain': row['domain'],
                'metadata': json.loads(row['metadata']) if row['metadata'] else None,
                'tags': json.loads(row['tags']) if row['tags'] else [],
                'assistant_id': row['assistant_id'],
                'sensitive': bool(row['sensitive']),
                'archived': bool(row['archived'])
            }
        
        return None
    
    def search_entities(self, 
                       query: Optional[str] = None,
                       entity_type: Optional[str] = None,
                       tags: Optional[List[str]] = None,
                       plugin_name: Optional[str] = None,
                       domain: Optional[str] = None,
                       assistant_id: Optional[str] = None,
                       since: Optional[int] = None,
                       until: Optional[int] = None,
                       occurred_since: Optional[int] = None,
                       occurred_until: Optional[int] = None,
                       limit: int = 50,
                       offset: int = 0,
                       include_archived: bool = False) -> SearchResults:
        """Search entities with various filters and return results + total count"""
        
        where_clauses = []
        params = []
        
        if entity_type:
            where_clauses.append("e.type = ?")
            params.append(entity_type)
        
        if assistant_id:
            where_clauses.append("e.assistant_id = ?")
            params.append(assistant_id)

        if plugin_name:
            where_clauses.append("e.plugin_name = ?")
            params.append(plugin_name)

        if domain:
            where_clauses.append("e.domain = ?")
            params.append(domain)
        
        if not include_archived:
            where_clauses.append("e.archived = 0")
        
        if since:
            where_clauses.append("e.created >= ?")
            params.append(since)
        
        if until:
            where_clauses.append("e.created <= ?")
            params.append(until)

        if occurred_since:
            where_clauses.append("e.occurred_at >= ?")
            params.append(occurred_since)

        if occurred_until:
            where_clauses.append("e.occurred_at <= ?")
            params.append(occurred_until)

        # Tags filter using json_each for exact tag match
        if tags:
            for tag in tags:
                where_clauses.append("EXISTS (SELECT 1 FROM json_each(e.tags) WHERE value = ?)")
                params.append(tag)
        
        filters = ' AND '.join(where_clauses)

        def _run_query(with_limit: bool = True):
            limit_clause = " LIMIT ? OFFSET ?" if with_limit else ""
            limit_params = [limit, offset] if with_limit else []

            if query:
                filter_sql = f" AND {filters}" if filters else ""
                sql = f"""
                    SELECT e.* FROM entities e
                    JOIN fts_entities f ON e.id = f.id
                    WHERE f.text MATCH ?
                    {filter_sql}
                    ORDER BY e.created DESC
                    {limit_clause}
                """
                return self.connection.execute(sql, [query] + params + limit_params)
            else:
                filter_sql = f" WHERE {filters}" if filters else ""
                sql = f"""
                    SELECT e.* FROM entities e
                    {filter_sql}
                    ORDER BY e.created DESC
                    {limit_clause}
                """
                return self.connection.execute(sql, params + limit_params)

        # Main query with pagination
        cur = _run_query(with_limit=True)
        rows = cur.fetchall()

        results = []
        for row in rows:
            results.append({
                'id': row['id'],
                'type': row['type'],
                'payload': json.loads(row['payload']),
                'created': row['created'],
                'updated': row['updated'],
                'occurred_at': row['occurred_at'],
                'plugin_name': row['plugin_name'],
                'domain': row['domain'],
                'metadata': json.loads(row['metadata']) if row['metadata'] else None,
                'tags': json.loads(row['tags']) if row['tags'] else [],
                'assistant_id': row['assistant_id'],
                'sensitive': bool(row['sensitive']),
                'archived': bool(row['archived'])
            })

        # Total count for pagination without loading all rows
        if query:
            filter_sql = f" AND {filters}" if filters else ""
            count_sql = f"""
                SELECT COUNT(*) as cnt FROM entities e
                JOIN fts_entities f ON e.id = f.id
                WHERE f.text MATCH ?
                {filter_sql}
            """
            count_params = [query] + params
        else:
            filter_sql = f" WHERE {filters}" if filters else ""
            count_sql = f"SELECT COUNT(*) as cnt FROM entities e {filter_sql}"
            count_params = params
        count_row = self.connection.execute(count_sql, count_params).fetchone()
        total_count = count_row['cnt'] if count_row else 0

        has_more = (offset + limit) < total_count

        return SearchResults(results, total_count, has_more)
    
    def delete_entity(self, entity_id: str) -> bool:
        """Delete an entity"""
        with self.transaction() as conn:
            conn.execute("DELETE FROM entities WHERE id = ?", (entity_id,))
            conn.execute("DELETE FROM links WHERE src = ? OR dst = ?", (entity_id, entity_id))
        
        return True
    
    # Link operations
    
    def create_link(self, src: str, dst: str, link_type: str, metadata: Optional[Dict] = None):
        """Create a link between entities"""
        with self.transaction() as conn:
            conn.execute("""
                INSERT OR REPLACE INTO links (src, dst, type, created, metadata)
                VALUES (?, ?, ?, ?, ?)
            """, (
                src, dst, link_type,
                int(time.time()),
                json.dumps(metadata or {})
            ))
    
    def get_links(self, entity_id: str, direction: str = "both") -> List[Dict[str, Any]]:
        """Get all links for an entity"""
        links = []
        
        if direction in ("both", "outgoing"):
            cur = self.connection.execute(
                "SELECT * FROM links WHERE src = ?",
                (entity_id,)
            )
            for row in cur:
                links.append({
                    'src': row['src'],
                    'dst': row['dst'],
                    'type': row['type'],
                    'created': row['created'],
                    'metadata': json.loads(row['metadata']) if row['metadata'] else {},
                    'direction': 'outgoing'
                })
        
        if direction in ("both", "incoming"):
            cur = self.connection.execute(
                "SELECT * FROM links WHERE dst = ?",
                (entity_id,)
            )
            for row in cur:
                links.append({
                    'src': row['src'],
                    'dst': row['dst'],
                    'type': row['type'],
                    'created': row['created'],
                    'metadata': json.loads(row['metadata']) if row['metadata'] else {},
                    'direction': 'incoming'
                })
        
        return links
    
    # Device operations
    
    def register_device(self, device: Dict[str, Any]) -> str:
        """Register a new device"""
        with self.transaction() as conn:
            conn.execute("""
                INSERT INTO devices (id, name, public_key, capabilities, 
                                   last_seen, device_type, os_version, 
                                   app_version, ip_address, council_member)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                device['id'],
                device['name'],
                device['public_key'],
                json.dumps(device['capabilities']),
                int(time.time()),
                device.get('device_type'),
                device.get('os_version'),
                device.get('app_version'),
                device.get('ip_address'),
                device.get('council_member')
            ))
        
        return device['id']
    
    def get_device(self, device_id: str) -> Optional[Dict[str, Any]]:
        """Get device by ID"""
        cur = self.connection.execute(
            "SELECT * FROM devices WHERE id = ?",
            (device_id,)
        )
        row = cur.fetchone()
        
        if row:
            return {
                'id': row['id'],
                'name': row['name'],
                'public_key': row['public_key'],
                'capabilities': json.loads(row['capabilities']),
                'last_seen': row['last_seen'],
                'device_type': row['device_type'],
                'os_version': row['os_version'],
                'app_version': row['app_version'],
                'ip_address': row['ip_address'],
                'council_member': row['council_member']
            }
        
        return None
    
    def update_device_seen(self, device_id: str, ip_address: Optional[str] = None):
        """Update device last seen timestamp"""
        with self.transaction() as conn:
            if ip_address:
                conn.execute(
                    "UPDATE devices SET last_seen = ?, ip_address = ? WHERE id = ?",
                    (int(time.time()), ip_address, device_id)
                )
            else:
                conn.execute(
                    "UPDATE devices SET last_seen = ? WHERE id = ?",
                    (int(time.time()), device_id)
                )
    
    # Job operations
    
    def create_job(self, job: Dict[str, Any]) -> str:
        """Create a new job"""
        with self.transaction() as conn:
            conn.execute("""
                INSERT INTO jobs (id, name, status, last_run, next_run, 
                                payload, retries, rrule, max_retries, 
                                timeout_seconds, error_message, result)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                job['id'],
                job['name'],
                job['status'],
                job.get('last_run'),
                job.get('next_run'),
                json.dumps(job.get('payload', {})),
                job.get('retries', 0),
                job.get('rrule'),
                job.get('max_retries', 3),
                job.get('timeout_seconds', 300),
                job.get('error_message'),
                json.dumps(job.get('result')) if job.get('result') else None
            ))
        
        return job['id']
    
    def update_job(self, job_id: str, updates: Dict[str, Any]):
        """Update job status and details"""
        set_clauses = []
        params = []
        
        for key, value in updates.items():
            if key in ('payload', 'result'):
                set_clauses.append(f"{key} = ?")
                params.append(json.dumps(value))
            else:
                set_clauses.append(f"{key} = ?")
                params.append(value)
        
        params.append(job_id)
        
        with self.transaction() as conn:
            conn.execute(
                f"UPDATE jobs SET {', '.join(set_clauses)} WHERE id = ?",
                params
            )
    
    def get_pending_jobs(self) -> List[Dict[str, Any]]:
        """Get jobs ready to run"""
        cur = self.connection.execute("""
            SELECT * FROM jobs 
            WHERE status IN ('pending', 'failed') 
            AND (next_run IS NULL OR next_run <= ?)
            AND retries < max_retries
            ORDER BY next_run
        """, (int(time.time()),))
        
        jobs = []
        for row in cur:
            jobs.append({
                'id': row['id'],
                'name': row['name'],
                'status': row['status'],
                'last_run': row['last_run'],
                'next_run': row['next_run'],
                'payload': json.loads(row['payload']) if row['payload'] else {},
                'retries': row['retries'],
                'rrule': row['rrule'],
                'max_retries': row['max_retries'],
                'timeout_seconds': row['timeout_seconds'],
                'error_message': row['error_message'],
                'result': json.loads(row['result']) if row['result'] else None
            })
        
        return jobs
    
    # Utility methods
    
    def vacuum(self):
        """Optimize database"""
        self.connection.execute("VACUUM")
    
    def checkpoint(self):
        """Checkpoint WAL"""
        self.connection.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    
    def get_stats(self) -> Dict[str, Any]:
        """Get database statistics"""
        stats = {}
        
        # Entity counts
        cur = self.connection.execute(
            "SELECT type, COUNT(*) as count FROM entities GROUP BY type"
        )
        stats['entities_by_type'] = {row['type']: row['count'] for row in cur}
        
        # Total entities
        cur = self.connection.execute("SELECT COUNT(*) as count FROM entities")
        stats['total_entities'] = cur.fetchone()['count']
        
        # Link count
        cur = self.connection.execute("SELECT COUNT(*) as count FROM links")
        stats['total_links'] = cur.fetchone()['count']
        
        # Device count
        cur = self.connection.execute("SELECT COUNT(*) as count FROM devices")
        stats['total_devices'] = cur.fetchone()['count']
        
        # Job stats
        cur = self.connection.execute(
            "SELECT status, COUNT(*) as count FROM jobs GROUP BY status"
        )
        stats['jobs_by_status'] = {row['status']: row['count'] for row in cur}
        
        # Database size
        cur = self.connection.execute("SELECT page_count * page_size as size FROM pragma_page_count(), pragma_page_size()")
        stats['database_size_bytes'] = cur.fetchone()['size']
        
        return stats
    
    def close(self):
        """Close database connection"""
        if self._connection:
            self._connection.close()
            self._connection = None


# Module-level functions for backward compatibility and convenience

def get_db_path(root: Optional[str] = None) -> Path:
    """Get database path"""
    return get_state_db_path(root)


def migrate(db_path: Optional[str] = None):
    """Run database migrations"""
    if db_path is None:
        db_path = str(get_db_path())
    
    db = Database()
    db.initialize()
    db.close()
    
    logger.info(f"Database migrated at {db_path}")


if __name__ == "__main__":
    # Run migration when called directly
    migrate()
    print("Database initialized successfully")
