-- Archie's Memory Database Schema
-- Long-term memory storage for AI assistants

-- Main memory entries table
CREATE TABLE IF NOT EXISTS memory_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assistant_id TEXT NOT NULL DEFAULT 'percy',
    plugin_source TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    entry_type TEXT NOT NULL,  -- 'interaction', 'reminder', 'calendar', 'journal', etc.
    content TEXT NOT NULL,
    metadata JSON,
    tags TEXT,  -- Comma-separated tags
    confidence REAL DEFAULT 1.0,
    source_method TEXT,  -- 'voice', 'ui', 'automation'
    archived BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- User interactions with assistants
CREATE TABLE IF NOT EXISTS interactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assistant_id TEXT NOT NULL DEFAULT 'percy',
    user_message TEXT,
    assistant_response TEXT,
    context TEXT,  -- Additional context data
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    session_id TEXT,
    plugin_used TEXT,
    intent_detected TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Detected patterns and insights
CREATE TABLE IF NOT EXISTS patterns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pattern_type TEXT NOT NULL,  -- 'habit', 'trend', 'anomaly', 'correlation'
    description TEXT NOT NULL,
    confidence REAL DEFAULT 1.0,
    frequency TEXT,  -- 'daily', 'weekly', 'monthly'
    data_points INTEGER DEFAULT 1,
    first_detected DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_confirmed DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'active',  -- 'active', 'inactive', 'archived'
    metadata JSON,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Generated insights and summaries
CREATE TABLE IF NOT EXISTS insights (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    insight_type TEXT NOT NULL,  -- 'weekly_summary', 'monthly_report', 'suggestion'
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    related_patterns TEXT,  -- Comma-separated pattern IDs
    generated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    relevance_score REAL DEFAULT 1.0,
    read_status BOOLEAN DEFAULT FALSE,
    archived BOOLEAN DEFAULT FALSE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Authentication tokens for assistants
CREATE TABLE IF NOT EXISTS assistant_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assistant_id TEXT NOT NULL UNIQUE,
    token_hash TEXT NOT NULL,
    permissions TEXT NOT NULL DEFAULT 'read,write',  -- Comma-separated permissions
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME,
    last_used DATETIME,
    active BOOLEAN DEFAULT TRUE
);

-- Device registration for Percy and other clients
CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,  -- UUID hex string
    name TEXT NOT NULL,
    public_key_pem TEXT,  -- PEM-encoded public key (optional)
    permissions TEXT NOT NULL DEFAULT 'read,write',  -- Comma-separated permissions
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    is_active BOOLEAN DEFAULT TRUE,
    metadata JSON
);

CREATE INDEX IF NOT EXISTS idx_devices_name ON devices(name);
CREATE INDEX IF NOT EXISTS idx_devices_active ON devices(is_active);

-- User accounts for web login
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT,
    email TEXT,
    permissions TEXT NOT NULL DEFAULT 'read,write',  -- Comma-separated permissions
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_login DATETIME,
    is_active BOOLEAN DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);

-- User settings and preferences
CREATE TABLE IF NOT EXISTS user_settings (
    user_id INTEGER PRIMARY KEY,
    -- Account settings
    display_name TEXT,
    avatar_url TEXT,
    timezone TEXT DEFAULT 'UTC',
    language TEXT DEFAULT 'en',
    -- Appearance settings
    theme_mode TEXT DEFAULT 'dark',  -- 'dark', 'light', 'system'
    accent_color TEXT DEFAULT 'purple',
    density TEXT DEFAULT 'comfortable',  -- 'cozy', 'comfortable', 'compact'
    reduce_motion BOOLEAN DEFAULT FALSE,
    high_contrast BOOLEAN DEFAULT FALSE,
    -- Notification settings
    notifications_json TEXT DEFAULT '{}',  -- JSON for detailed notification prefs
    quiet_hours_start TEXT,  -- HH:MM format
    quiet_hours_end TEXT,
    digest_frequency TEXT DEFAULT 'weekly',  -- 'daily', 'weekly', 'monthly', 'never'
    digest_time TEXT DEFAULT '09:00',
    -- Privacy settings
    analytics_opt_in BOOLEAN DEFAULT TRUE,
    personalization_opt_in BOOLEAN DEFAULT TRUE,
    data_retention_days INTEGER DEFAULT 365,
    -- Advanced settings
    debug_mode BOOLEAN DEFAULT FALSE,
    logging_level TEXT DEFAULT 'normal',  -- 'normal', 'verbose', 'debug'
    experimental_features_json TEXT DEFAULT '{}',
    -- Timestamps
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Trigger to update settings timestamp
CREATE TRIGGER IF NOT EXISTS update_settings_timestamp AFTER UPDATE ON user_settings
BEGIN
    UPDATE user_settings SET updated_at = CURRENT_TIMESTAMP WHERE user_id = NEW.user_id;
END;

-- Device pairing sessions (temporary, expire after use)
CREATE TABLE IF NOT EXISTS pairing_sessions (
    id TEXT PRIMARY KEY,  -- UUID
    pairing_code TEXT NOT NULL UNIQUE,
    expected_device_type TEXT DEFAULT 'assistant',
    expected_device_name TEXT,
    status TEXT DEFAULT 'pending',  -- 'pending', 'completed', 'expired'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    completed_device_id TEXT,  -- Set when pairing completes
    FOREIGN KEY (completed_device_id) REFERENCES devices(id)
);

CREATE INDEX IF NOT EXISTS idx_pairing_code ON pairing_sessions(pairing_code);
CREATE INDEX IF NOT EXISTS idx_pairing_status ON pairing_sessions(status);

-- API keys for external integrations
CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    key_hash TEXT NOT NULL,
    key_prefix TEXT NOT NULL,  -- First 8 chars for identification
    permissions TEXT DEFAULT 'read',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME,
    last_used DATETIME,
    is_active BOOLEAN DEFAULT TRUE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_prefix ON api_keys(key_prefix);

-- Connected integrations (OAuth tokens, etc.)
CREATE TABLE IF NOT EXISTS integrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    provider TEXT NOT NULL,  -- 'google', 'spotify', 'notion', etc.
    access_token_encrypted TEXT,
    refresh_token_encrypted TEXT,
    token_expires_at DATETIME,
    scopes TEXT,
    settings_json TEXT DEFAULT '{}',
    connected_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_sync DATETIME,
    status TEXT DEFAULT 'active',  -- 'active', 'error', 'disconnected'
    error_message TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, provider)
);

CREATE INDEX IF NOT EXISTS idx_integrations_user ON integrations(user_id);
CREATE INDEX IF NOT EXISTS idx_integrations_provider ON integrations(provider);

-- Audit log for security and access tracking
CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assistant_id TEXT,
    action TEXT NOT NULL,  -- 'read', 'write', 'delete', 'query', 'auth'
    resource TEXT,  -- Table/endpoint accessed
    ip_address TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
    status TEXT NOT NULL,  -- 'success', 'failure', 'blocked'
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Memory pruning rules and history
CREATE TABLE IF NOT EXISTS pruning_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rule_type TEXT NOT NULL,  -- 'redundancy', 'age', 'relevance'
    entries_affected INTEGER DEFAULT 0,
    bytes_freed INTEGER DEFAULT 0,
    executed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    details TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_memory_timestamp ON memory_entries(timestamp);
CREATE INDEX IF NOT EXISTS idx_memory_assistant ON memory_entries(assistant_id);
CREATE INDEX IF NOT EXISTS idx_memory_type ON memory_entries(entry_type);
CREATE INDEX IF NOT EXISTS idx_memory_archived ON memory_entries(archived);
CREATE INDEX IF NOT EXISTS idx_interactions_timestamp ON interactions(timestamp);
CREATE INDEX IF NOT EXISTS idx_interactions_assistant ON interactions(assistant_id);
CREATE INDEX IF NOT EXISTS idx_patterns_type ON patterns(pattern_type);
CREATE INDEX IF NOT EXISTS idx_patterns_status ON patterns(status);
CREATE INDEX IF NOT EXISTS idx_insights_type ON insights(insight_type);
CREATE INDEX IF NOT EXISTS idx_insights_archived ON insights(archived);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log(timestamp);
CREATE INDEX IF NOT EXISTS idx_audit_assistant ON audit_log(assistant_id);

-- Full-text search virtual table for memory content
CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
    content,
    tags,
    content='memory_entries',
    content_rowid='id'
);

-- Triggers to keep FTS table in sync
CREATE TRIGGER IF NOT EXISTS memory_fts_insert AFTER INSERT ON memory_entries
BEGIN
    INSERT INTO memory_fts(rowid, content, tags) VALUES (NEW.id, NEW.content, NEW.tags);
END;

CREATE TRIGGER IF NOT EXISTS memory_fts_delete AFTER DELETE ON memory_entries
BEGIN
    DELETE FROM memory_fts WHERE rowid = OLD.id;
END;

CREATE TRIGGER IF NOT EXISTS memory_fts_update AFTER UPDATE ON memory_entries
BEGIN
    DELETE FROM memory_fts WHERE rowid = OLD.id;
    INSERT INTO memory_fts(rowid, content, tags) VALUES (NEW.id, NEW.content, NEW.tags);
END;

-- Update timestamp triggers
CREATE TRIGGER IF NOT EXISTS update_memory_timestamp AFTER UPDATE ON memory_entries
BEGIN
    UPDATE memory_entries SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
END;