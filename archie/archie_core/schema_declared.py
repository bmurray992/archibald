"""Declared schema — the independent contract for Archie's SQLite databases.

This file is hand-written, **not** derived from migration files or live DB
introspection. That independence is the whole point: it lets the verifier
detect any divergence — including a hand-rolled ``ALTER TABLE`` "fix" that
bypassed the migrator.

Format: ``{table_name: {column_name: type_hint}}``. Types are informational
only — the verifier checks column *existence*, not affinity (SQLite types are
too loose for affinity checks to be useful). Extra tables or columns in the
live DB are tolerated; only missing ones fail boot.

Phase 2 (current): declared schemas describe the OLD databases:
- ``STATE_SCHEMA``   → long_memory.sqlite3 (the existing state-shaped DB)
- ``LEGACY_SCHEMA``  → memory.db (mixed state + events; split at Phase 5)

Phase 5 cutover: rename to ``STATE_SCHEMA`` + add ``EVENTS_SCHEMA``, delete
``LEGACY_SCHEMA``. Per-table classification (state vs events) is determined
by the consolidation migrator's ``discover`` subcommand.

Both schemas are seeded from the CREATE TABLE statements in:
- archie_core/db.py::Database._create_schema (+ _migrate_to_v2 ALTERs)
- database/schema.sql
- database/migrations/001_add_security_tables.sql

When the Pi's verifier reveals drift on first boot of Phase 2, the resolution
is to author a one-off ``.sql`` migration in the appropriate migrations dir
that brings the live DB up to declared.
"""

from __future__ import annotations


# ---------------------------------------------------------------------------
# STATE database: long_memory.sqlite3
# Source: archie_core/db.py::_create_schema() + _migrate_to_v2()
# ---------------------------------------------------------------------------

STATE_SCHEMA: dict[str, dict[str, str]] = {
    "entities": {
        "id": "TEXT",
        "type": "TEXT",
        "payload": "TEXT",
        "created": "INTEGER",
        "updated": "INTEGER",
        # Added by _migrate_to_v2
        "occurred_at": "INTEGER",
        "plugin_name": "TEXT",
        "domain": "TEXT",
        "metadata": "TEXT",
        # Present in _create_schema
        "tags": "TEXT",
        "assistant_id": "TEXT",
        "sensitive": "BOOLEAN",
        "archived": "BOOLEAN",
    },
    "links": {
        "src": "TEXT",
        "dst": "TEXT",
        "type": "TEXT",
        "created": "INTEGER",
        "metadata": "TEXT",
    },
    "devices": {
        "id": "TEXT",
        "name": "TEXT",
        "public_key": "TEXT",
        "capabilities": "TEXT",
        "last_seen": "INTEGER",
        "device_type": "TEXT",
        "os_version": "TEXT",
        "app_version": "TEXT",
        "ip_address": "TEXT",
        "council_member": "TEXT",
    },
    "files": {
        "id": "TEXT",
        "hash": "TEXT",
        "path": "TEXT",
        "size": "INTEGER",
        "created": "INTEGER",
        "tags": "TEXT",
        "meta": "TEXT",
    },
    "jobs": {
        "id": "TEXT",
        "name": "TEXT",
        "status": "TEXT",
        "last_run": "INTEGER",
        "next_run": "INTEGER",
        "payload": "TEXT",
        "retries": "INTEGER",
        "rrule": "TEXT",
        "max_retries": "INTEGER",
        "timeout_seconds": "INTEGER",
        "error_message": "TEXT",
        "result": "TEXT",
    },
    "settings": {
        "key": "TEXT",
        "value": "TEXT",
    },
    "council_members": {
        "id": "TEXT",
        "name": "TEXT",
        "role": "TEXT",
        "capabilities": "TEXT",
        "endpoint_url": "TEXT",
        "public_key": "TEXT",
        "status": "TEXT",
        "joined_at": "INTEGER",
    },
    "council_meetings": {
        "id": "TEXT",
        "summoner": "TEXT",
        "topic": "TEXT",
        "participants": "TEXT",
        "status": "TEXT",
        "created_at": "INTEGER",
        "completed_at": "INTEGER",
        "context": "TEXT",
        "deliberations": "TEXT",
        "draft_response": "TEXT",
        "final_response": "TEXT",
    },
    "audit_log": {
        "id": "INTEGER",
        "assistant_id": "TEXT",
        "action": "TEXT",
        "resource": "TEXT",
        "ip_address": "TEXT",
        "timestamp": "DATETIME",
        "status": "TEXT",
        "details": "TEXT",
        "created_at": "DATETIME",
    },
}


# ---------------------------------------------------------------------------
# LEGACY database: memory.db
# Source: database/schema.sql + database/migrations/001_add_security_tables.sql
# ---------------------------------------------------------------------------

LEGACY_SCHEMA: dict[str, dict[str, str]] = {
    "memory_entries": {
        "id": "INTEGER",
        "assistant_id": "TEXT",
        "plugin_source": "TEXT",
        "timestamp": "DATETIME",
        "entry_type": "TEXT",
        "content": "TEXT",
        "metadata": "JSON",
        "tags": "TEXT",
        "confidence": "REAL",
        "source_method": "TEXT",
        "archived": "BOOLEAN",
        "created_at": "DATETIME",
        "updated_at": "DATETIME",
    },
    "interactions": {
        "id": "INTEGER",
        "assistant_id": "TEXT",
        "user_message": "TEXT",
        "assistant_response": "TEXT",
        "context": "TEXT",
        "timestamp": "DATETIME",
        "session_id": "TEXT",
        "plugin_used": "TEXT",
        "intent_detected": "TEXT",
        "created_at": "DATETIME",
    },
    "patterns": {
        "id": "INTEGER",
        "pattern_type": "TEXT",
        "description": "TEXT",
        "confidence": "REAL",
        "frequency": "TEXT",
        "data_points": "INTEGER",
        "first_detected": "DATETIME",
        "last_confirmed": "DATETIME",
        "status": "TEXT",
        "metadata": "JSON",
        "created_at": "DATETIME",
    },
    "insights": {
        "id": "INTEGER",
        "insight_type": "TEXT",
        "title": "TEXT",
        "content": "TEXT",
        "related_patterns": "TEXT",
        "generated_at": "DATETIME",
        "relevance_score": "REAL",
        "read_status": "BOOLEAN",
        "archived": "BOOLEAN",
        "created_at": "DATETIME",
    },
    "assistant_tokens": {
        "id": "INTEGER",
        "assistant_id": "TEXT",
        "token_hash": "TEXT",
        "permissions": "TEXT",
        "created_at": "DATETIME",
        "expires_at": "DATETIME",
        "last_used": "DATETIME",
        "active": "BOOLEAN",
    },
    "devices": {
        "id": "TEXT",
        "name": "TEXT",
        "public_key_pem": "TEXT",
        "permissions": "TEXT",
        "created_at": "DATETIME",
        "last_seen_at": "DATETIME",
        "is_active": "BOOLEAN",
        "metadata": "JSON",
    },
    "users": {
        "id": "INTEGER",
        "username": "TEXT",
        "password_hash": "TEXT",
        "full_name": "TEXT",
        "email": "TEXT",
        "permissions": "TEXT",
        "created_at": "DATETIME",
        "updated_at": "DATETIME",
        "last_login": "DATETIME",
        "is_active": "BOOLEAN",
    },
    "user_settings": {
        "user_id": "INTEGER",
        "display_name": "TEXT",
        "avatar_url": "TEXT",
        "timezone": "TEXT",
        "language": "TEXT",
        "theme_mode": "TEXT",
        "accent_color": "TEXT",
        "density": "TEXT",
        "reduce_motion": "BOOLEAN",
        "high_contrast": "BOOLEAN",
        "notifications_json": "TEXT",
        "quiet_hours_start": "TEXT",
        "quiet_hours_end": "TEXT",
        "digest_frequency": "TEXT",
        "digest_time": "TEXT",
        "analytics_opt_in": "BOOLEAN",
        "personalization_opt_in": "BOOLEAN",
        "data_retention_days": "INTEGER",
        "debug_mode": "BOOLEAN",
        "logging_level": "TEXT",
        "experimental_features_json": "TEXT",
        "created_at": "DATETIME",
        "updated_at": "DATETIME",
    },
    "pairing_sessions": {
        "id": "TEXT",
        "pairing_code": "TEXT",
        "expected_device_type": "TEXT",
        "expected_device_name": "TEXT",
        "status": "TEXT",
        "created_at": "DATETIME",
        "expires_at": "DATETIME",
        "completed_device_id": "TEXT",
    },
    "api_keys": {
        "id": "INTEGER",
        "user_id": "INTEGER",
        "name": "TEXT",
        "key_hash": "TEXT",
        "key_prefix": "TEXT",
        "permissions": "TEXT",
        "created_at": "DATETIME",
        "expires_at": "DATETIME",
        "last_used": "DATETIME",
        "is_active": "BOOLEAN",
    },
    "integrations": {
        "id": "INTEGER",
        "user_id": "INTEGER",
        "provider": "TEXT",
        "access_token_encrypted": "TEXT",
        "refresh_token_encrypted": "TEXT",
        "token_expires_at": "DATETIME",
        "scopes": "TEXT",
        "settings_json": "TEXT",
        "connected_at": "DATETIME",
        "last_sync": "DATETIME",
        "status": "TEXT",
        "error_message": "TEXT",
    },
    "audit_log": {
        "id": "INTEGER",
        "assistant_id": "TEXT",
        "action": "TEXT",
        "resource": "TEXT",
        "ip_address": "TEXT",
        "timestamp": "DATETIME",
        "status": "TEXT",
        "details": "TEXT",
        "created_at": "DATETIME",
        # Added by migration 001_add_security_tables.sql
        "event_type": "TEXT",
        "user_agent": "TEXT",
        "user_id": "INTEGER",
        "session_id": "TEXT",
        "severity": "TEXT",
        "geo_country": "TEXT",
        "geo_city": "TEXT",
        "suspicious": "INTEGER",
        "rules_triggered": "TEXT",
    },
    "pruning_history": {
        "id": "INTEGER",
        "rule_type": "TEXT",
        "entries_affected": "INTEGER",
        "bytes_freed": "INTEGER",
        "executed_at": "DATETIME",
        "details": "TEXT",
        "created_at": "DATETIME",
    },
    "security_notifications": {
        "id": "INTEGER",
        "event_id": "INTEGER",
        "notification_type": "TEXT",
        "severity": "TEXT",
        "title": "TEXT",
        "message": "TEXT",
        "sent": "INTEGER",
        "created_at": "DATETIME",
    },
    "ip_blocks": {
        "id": "INTEGER",
        "ip_address": "TEXT",
        "reason": "TEXT",
        "blocked_at": "DATETIME",
        "expires_at": "DATETIME",
        "is_permanent": "INTEGER",
    },
}
