-- 001_initial_consolidation: build events.db from scratch.
--
-- All tables sourced from memory.db's append-mostly tables: audit_log
-- (with the full Security Center column set), pruning_history, and
-- security_notifications. DDL captured verbatim from the live Pi on
-- 2026-06-17 via scripts/consolidate_dbs.py discover.

PRAGMA foreign_keys = ON;


-- audit_log
CREATE TABLE audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assistant_id TEXT,
    action TEXT NOT NULL,  -- 'read', 'write', 'delete', 'query', 'auth'
    resource TEXT,  -- Table/endpoint accessed
    ip_address TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL,  -- 'success', 'failure', 'blocked'
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
, user_id INTEGER DEFAULT NULL, session_id TEXT DEFAULT NULL, severity TEXT DEFAULT 'info', user_agent TEXT DEFAULT NULL, geo_country TEXT DEFAULT NULL, geo_city TEXT DEFAULT NULL, suspicious BOOLEAN DEFAULT 0, rules_triggered TEXT DEFAULT '[]', event_type TEXT DEFAULT NULL);

CREATE INDEX idx_audit_assistant ON audit_log(assistant_id);
CREATE INDEX idx_audit_assistant_action 
            ON audit_log(assistant_id, action, timestamp);
CREATE INDEX idx_audit_ip ON audit_log(ip_address);
CREATE INDEX idx_audit_session ON audit_log(session_id);
CREATE INDEX idx_audit_severity ON audit_log(severity);
CREATE INDEX idx_audit_suspicious ON audit_log(suspicious) WHERE suspicious = 1;
CREATE INDEX idx_audit_timestamp ON audit_log(timestamp);
CREATE INDEX idx_audit_user ON audit_log(user_id);


-- pruning_history
CREATE TABLE pruning_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_type TEXT NOT NULL,  -- 'redundancy', 'age', 'relevance'
    entries_affected INTEGER DEFAULT 0,
    bytes_freed INTEGER DEFAULT 0,
    executed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);



-- security_notifications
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
                );

CREATE INDEX idx_security_notifications_sent ON security_notifications(sent) WHERE sent = 0;
CREATE INDEX idx_security_notifications_severity ON security_notifications(severity);
CREATE INDEX idx_security_notifications_type ON security_notifications(notification_type);
