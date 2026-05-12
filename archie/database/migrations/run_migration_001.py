#!/usr/bin/env python3
"""
Security Center Database Migration Runner
Safely applies 001_add_security_tables.sql migration
"""
import sqlite3
import sys
from pathlib import Path

# Get database path
db_path = Path(__file__).parent.parent / "memory.db"
migration_path = Path(__file__).parent / "001_add_security_tables.sql"

def column_exists(cursor, table_name, column_name):
    """Check if a column exists in a table"""
    cursor.execute(f"PRAGMA table_info({table_name})")
    columns = [row[1] for row in cursor.fetchall()]
    return column_name in columns

def table_exists(cursor, table_name):
    """Check if a table exists"""
    cursor.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
        (table_name,)
    )
    return cursor.fetchone() is not None

def run_migration():
    print(f"🔧 Running Security Center migration on {db_path}")

    if not db_path.exists():
        print(f"❌ Database not found at {db_path}")
        sys.exit(1)

    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    try:
        # ============================================
        # 1. Extend audit_log table
        # ============================================
        print("\n📋 Step 1: Extending audit_log table...")
        audit_columns = [
            # event_type is what audit_dispatcher.log_event() writes to;
            # missing it causes login to 500 with "no such column: event_type".
            ("event_type", "TEXT DEFAULT NULL"),
            ("user_id", "INTEGER DEFAULT NULL"),
            ("session_id", "TEXT DEFAULT NULL"),
            ("severity", "TEXT DEFAULT 'info'"),
            ("user_agent", "TEXT DEFAULT NULL"),
            ("geo_country", "TEXT DEFAULT NULL"),
            ("geo_city", "TEXT DEFAULT NULL"),
            ("suspicious", "BOOLEAN DEFAULT 0"),
            ("rules_triggered", "TEXT DEFAULT '[]'"),
        ]

        for col_name, col_def in audit_columns:
            if not column_exists(cursor, "audit_log", col_name):
                print(f"  ✓ Adding column: {col_name}")
                cursor.execute(f"ALTER TABLE audit_log ADD COLUMN {col_name} {col_def}")
            else:
                print(f"  ⊘ Column already exists: {col_name}")

        # Add audit_log indexes
        indexes = [
            ("idx_audit_suspicious", "CREATE INDEX IF NOT EXISTS idx_audit_suspicious ON audit_log(suspicious) WHERE suspicious = 1"),
            ("idx_audit_severity", "CREATE INDEX IF NOT EXISTS idx_audit_severity ON audit_log(severity)"),
            ("idx_audit_user", "CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id)"),
            ("idx_audit_session", "CREATE INDEX IF NOT EXISTS idx_audit_session ON audit_log(session_id)"),
            ("idx_audit_ip", "CREATE INDEX IF NOT EXISTS idx_audit_ip ON audit_log(ip_address)"),
        ]
        for idx_name, idx_sql in indexes:
            cursor.execute(idx_sql)
            print(f"  ✓ Created index: {idx_name}")

        # ============================================
        # 2. Extend devices table
        # ============================================
        print("\n📱 Step 2: Extending devices table...")
        device_columns = [
            ("trust_level", "TEXT DEFAULT 'new'"),
            ("fingerprint", "TEXT DEFAULT NULL"),
            ("failed_auth_attempts", "INTEGER DEFAULT 0"),
            ("last_failed_auth", "DATETIME DEFAULT NULL"),
            ("last_known_ip", "TEXT DEFAULT NULL"),
            ("last_known_geo", "TEXT DEFAULT NULL"),
        ]

        for col_name, col_def in device_columns:
            if not column_exists(cursor, "devices", col_name):
                print(f"  ✓ Adding column: {col_name}")
                cursor.execute(f"ALTER TABLE devices ADD COLUMN {col_name} {col_def}")
            else:
                print(f"  ⊘ Column already exists: {col_name}")

        # Add devices indexes
        device_indexes = [
            ("idx_devices_trust", "CREATE INDEX IF NOT EXISTS idx_devices_trust ON devices(trust_level)"),
            ("idx_devices_fingerprint", "CREATE INDEX IF NOT EXISTS idx_devices_fingerprint ON devices(fingerprint)"),
            ("idx_devices_failed_attempts", "CREATE INDEX IF NOT EXISTS idx_devices_failed_attempts ON devices(failed_auth_attempts) WHERE failed_auth_attempts > 0"),
        ]
        for idx_name, idx_sql in device_indexes:
            cursor.execute(idx_sql)
            print(f"  ✓ Created index: {idx_name}")

        # ============================================
        # 3. Create sessions table
        # ============================================
        print("\n🔑 Step 3: Creating sessions table...")
        if not table_exists(cursor, "sessions"):
            cursor.execute("""
                CREATE TABLE sessions (
                    id TEXT PRIMARY KEY,
                    user_id INTEGER DEFAULT 1,
                    device_id TEXT,
                    ip_address TEXT,
                    user_agent TEXT,
                    geo_country TEXT,
                    geo_city TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    last_activity DATETIME DEFAULT CURRENT_TIMESTAMP,
                    expires_at DATETIME NOT NULL,
                    is_active BOOLEAN DEFAULT 1,
                    FOREIGN KEY (device_id) REFERENCES devices(id) ON DELETE CASCADE
                )
            """)
            print("  ✓ Created sessions table")

            # Add indexes
            session_indexes = [
                "CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id)",
                "CREATE INDEX IF NOT EXISTS idx_sessions_device ON sessions(device_id)",
                "CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(is_active) WHERE is_active = 1",
                "CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at)",
                "CREATE INDEX IF NOT EXISTS idx_sessions_last_activity ON sessions(last_activity)",
            ]
            for idx_sql in session_indexes:
                cursor.execute(idx_sql)
            print("  ✓ Created sessions indexes")
        else:
            print("  ⊘ Sessions table already exists")

        # ============================================
        # 4. Create security_rules table
        # ============================================
        print("\n🛡️  Step 4: Creating security_rules table...")
        if not table_exists(cursor, "security_rules"):
            cursor.execute("""
                CREATE TABLE security_rules (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    rule_type TEXT NOT NULL,
                    description TEXT,
                    threshold_value INTEGER DEFAULT NULL,
                    threshold_window INTEGER DEFAULT NULL,
                    enabled BOOLEAN DEFAULT 1,
                    severity TEXT DEFAULT 'warning',
                    action TEXT DEFAULT 'flag',
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """)
            print("  ✓ Created security_rules table")

            cursor.execute("CREATE INDEX IF NOT EXISTS idx_security_rules_enabled ON security_rules(enabled) WHERE enabled = 1")
            print("  ✓ Created security_rules index")

            # Insert default rules
            default_rules = [
                ('repeated_failures', 'Repeated Failed Logins', 'threshold', 'Detects multiple failed login attempts from the same IP', 3, 300, 'warning', 'flag'),
                ('new_device', 'New Device Detection', 'anomaly', 'Flags first-time device logins', None, None, 'info', 'flag'),
                ('ip_mismatch', 'IP Address Change', 'anomaly', 'Detects when a known device connects from a new IP', None, None, 'warning', 'flag'),
                ('geo_anomaly', 'Geographic Anomaly', 'anomaly', 'Detects logins from unexpected countries', None, None, 'warning', 'flag'),
                ('token_abuse', 'Token Misuse', 'pattern', 'Detects use of revoked or expired tokens', None, None, 'critical', 'block'),
            ]

            cursor.executemany(
                "INSERT INTO security_rules (id, name, rule_type, description, threshold_value, threshold_window, severity, action) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                default_rules
            )
            print(f"  ✓ Inserted {len(default_rules)} default security rules")
        else:
            print("  ⊘ Security_rules table already exists")

        # ============================================
        # 5. Create lockdown_config table
        # ============================================
        print("\n🔒 Step 5: Creating lockdown_config table...")
        if not table_exists(cursor, "lockdown_config"):
            cursor.execute("""
                CREATE TABLE lockdown_config (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    enabled BOOLEAN DEFAULT 0,
                    whitelist_ips TEXT DEFAULT '[]',
                    whitelist_devices TEXT DEFAULT '[]',
                    enabled_at DATETIME DEFAULT NULL,
                    enabled_by TEXT DEFAULT NULL,
                    duration_minutes INTEGER DEFAULT NULL,
                    expires_at DATETIME DEFAULT NULL,
                    reason TEXT DEFAULT NULL,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """)
            cursor.execute("INSERT INTO lockdown_config (id, enabled) VALUES (1, 0)")
            print("  ✓ Created lockdown_config table with default config")
        else:
            print("  ⊘ Lockdown_config table already exists")

        # ============================================
        # 6. Create blocked_ips table
        # ============================================
        print("\n🚫 Step 6: Creating blocked_ips table...")
        if not table_exists(cursor, "blocked_ips"):
            cursor.execute("""
                CREATE TABLE blocked_ips (
                    ip_address TEXT PRIMARY KEY,
                    reason TEXT,
                    blocked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    blocked_by TEXT,
                    expires_at DATETIME DEFAULT NULL,
                    is_active BOOLEAN DEFAULT 1
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_blocked_ips_active ON blocked_ips(is_active) WHERE is_active = 1")
            print("  ✓ Created blocked_ips table")
        else:
            print("  ⊘ Blocked_ips table already exists")

        # ============================================
        # 7. Create security_notifications table
        # ============================================
        print("\n📬 Step 7: Creating security_notifications table...")
        if not table_exists(cursor, "security_notifications"):
            cursor.execute("""
                CREATE TABLE security_notifications (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    event_id INTEGER,
                    notification_type TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    title TEXT NOT NULL,
                    message TEXT NOT NULL,
                    sent BOOLEAN DEFAULT 0,
                    sent_at DATETIME DEFAULT NULL,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (event_id) REFERENCES audit_log(id) ON DELETE CASCADE
                )
            """)

            notification_indexes = [
                "CREATE INDEX IF NOT EXISTS idx_security_notifications_sent ON security_notifications(sent) WHERE sent = 0",
                "CREATE INDEX IF NOT EXISTS idx_security_notifications_type ON security_notifications(notification_type)",
                "CREATE INDEX IF NOT EXISTS idx_security_notifications_severity ON security_notifications(severity)",
            ]
            for idx_sql in notification_indexes:
                cursor.execute(idx_sql)
            print("  ✓ Created security_notifications table")
        else:
            print("  ⊘ Security_notifications table already exists")

        # Commit all changes
        conn.commit()
        print("\n✅ Migration completed successfully!")
        print(f"\n📊 Summary:")
        print(f"  - Extended audit_log with {len(audit_columns)} new columns")
        print(f"  - Extended devices with {len(device_columns)} new columns")
        print(f"  - Created/verified 7 new security tables")
        print(f"  - Added {len(indexes) + len(device_indexes)} new indexes")

    except Exception as e:
        conn.rollback()
        print(f"\n❌ Migration failed: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        conn.close()

if __name__ == "__main__":
    run_migration()
