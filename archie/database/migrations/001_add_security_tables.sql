-- Migration 001: Add security center columns to audit_log
-- Also add security_notifications table

-- Add new columns to audit_log for security center
ALTER TABLE audit_log ADD COLUMN event_type TEXT;
ALTER TABLE audit_log ADD COLUMN user_agent TEXT;
ALTER TABLE audit_log ADD COLUMN user_id INTEGER DEFAULT 1;
ALTER TABLE audit_log ADD COLUMN session_id TEXT;
ALTER TABLE audit_log ADD COLUMN severity TEXT DEFAULT 'info';
ALTER TABLE audit_log ADD COLUMN geo_country TEXT;
ALTER TABLE audit_log ADD COLUMN geo_city TEXT;
ALTER TABLE audit_log ADD COLUMN suspicious INTEGER DEFAULT 0;
ALTER TABLE audit_log ADD COLUMN rules_triggered TEXT;

-- Create security_notifications table
CREATE TABLE IF NOT EXISTS security_notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER,
    notification_type TEXT DEFAULT 'in_app',
    severity TEXT DEFAULT 'info',
    title TEXT,
    message TEXT,
    sent INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (event_id) REFERENCES audit_log(id)
);

CREATE INDEX IF NOT EXISTS idx_notifications_event ON security_notifications(event_id);
CREATE INDEX IF NOT EXISTS idx_notifications_sent ON security_notifications(sent);

-- Create ip_blocks table for security rules
CREATE TABLE IF NOT EXISTS ip_blocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ip_address TEXT NOT NULL,
    reason TEXT,
    blocked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME,
    is_permanent INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_ip_blocks_ip ON ip_blocks(ip_address);
