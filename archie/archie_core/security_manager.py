"""
Archie's Security Manager - Security Center business logic
Provides overview stats, event queries, device/session management, lockdown, and IP blocking
"""
import sqlite3
import json
import csv
import io
import logging
from datetime import datetime, timedelta
from typing import Dict, Any, Optional, List
from pathlib import Path
from dataclasses import dataclass, field, asdict

from archie_core.db_paths import get_events_db_path, get_state_db_path

logger = logging.getLogger(__name__)


@dataclass
class SecurityOverview:
    """Security dashboard overview stats"""
    last_login: Optional[Dict[str, Any]] = None  # {timestamp, ip, geo, device}
    failed_attempts_24h: int = 0
    suspicious_events_7d: int = 0
    active_sessions: int = 0
    registered_devices: int = 0
    blocked_ips_count: int = 0
    lockdown_enabled: bool = False
    current_state: str = "secure"  # 'secure', 'warning', 'critical'
    unread_notifications: int = 0


@dataclass
class AuditEventRecord:
    """Audit event from database"""
    id: int
    event_type: str
    ip_address: str
    timestamp: str
    severity: str = "info"
    suspicious: bool = False
    rules_triggered: List[str] = field(default_factory=list)
    user_agent: Optional[str] = None
    user_id: Optional[int] = None
    session_id: Optional[str] = None
    device_id: Optional[str] = None
    details: Optional[str] = None
    geo_country: Optional[str] = None
    geo_city: Optional[str] = None


@dataclass
class EventFilters:
    """Filters for querying audit events"""
    event_types: Optional[List[str]] = None
    severity: Optional[str] = None
    suspicious_only: bool = False
    date_from: Optional[datetime] = None
    date_to: Optional[datetime] = None
    ip_address: Optional[str] = None
    device_id: Optional[str] = None


@dataclass
class PaginatedEvents:
    """Paginated audit event results"""
    events: List[AuditEventRecord]
    total: int
    page: int
    limit: int
    has_more: bool


@dataclass
class DeviceSecurityInfo:
    """Device with security-related information"""
    id: str
    name: str
    trust_level: str  # 'new', 'trusted', 'suspicious', 'blocked'
    last_seen_at: Optional[str] = None
    last_known_ip: Optional[str] = None
    last_known_geo: Optional[str] = None
    failed_auth_attempts: int = 0
    is_active: bool = True
    created_at: Optional[str] = None


@dataclass
class SessionInfo:
    """Active session information"""
    id: str
    user_id: int
    device_id: Optional[str] = None
    device_name: Optional[str] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    geo_country: Optional[str] = None
    geo_city: Optional[str] = None
    created_at: Optional[str] = None
    last_activity: Optional[str] = None
    expires_at: Optional[str] = None
    is_current: bool = False


@dataclass
class LockdownStatus:
    """Lockdown mode status"""
    enabled: bool = False
    whitelist_ips: List[str] = field(default_factory=list)
    whitelist_devices: List[str] = field(default_factory=list)
    enabled_at: Optional[str] = None
    enabled_by: Optional[str] = None
    duration_minutes: Optional[int] = None
    expires_at: Optional[str] = None
    reason: Optional[str] = None


@dataclass
class BlockedIP:
    """Blocked IP record"""
    ip_address: str
    reason: Optional[str] = None
    blocked_at: Optional[str] = None
    blocked_by: Optional[str] = None
    expires_at: Optional[str] = None
    is_active: bool = True


@dataclass
class SecurityRule:
    """Security rule configuration"""
    id: str
    name: str
    rule_type: str
    description: Optional[str] = None
    threshold_value: Optional[int] = None
    threshold_window: Optional[int] = None
    enabled: bool = True
    severity: str = "warning"
    action: str = "flag"


class SecurityManager:
    """
    Archie's security management system - handles Security Center operations
    """

    def __init__(
        self,
        state_db_path: Optional[str] = None,
        events_db_path: Optional[str] = None,
    ):
        """Security Center DB access.

        Queries span both consolidation stores: sessions, devices,
        security_rules, lockdown_config, blocked_ips live in state.db;
        audit_log lives in events.db. The connection opened by
        ``_get_connection`` is state.db with events.db attached as the
        alias ``events`` — audit_log queries are explicit (``events.audit_log``)
        and every other table stays unqualified.
        """
        self.state_db_path = Path(state_db_path) if state_db_path is not None else get_state_db_path()
        self.events_db_path = Path(events_db_path) if events_db_path is not None else get_events_db_path()
        # Old ad-hoc _ensure_tables ran a one-off migration file when
        # lockdown_config was missing; that's now handled by the per-DB
        # schema_migrator (state/001_initial_consolidation.sql).

    def _get_connection(self) -> sqlite3.Connection:
        """state.db open, events.db attached as 'events'. Row factory + FK on."""
        conn = sqlite3.connect(self.state_db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute("ATTACH DATABASE ? AS events", (str(self.events_db_path),))
        return conn

    def _has_security_columns(self, conn: sqlite3.Connection) -> bool:
        """Check if audit_log has security columns (always True post-consolidation)."""
        try:
            cursor = conn.execute("PRAGMA events.table_info(audit_log)")
            columns = {row[1] for row in cursor.fetchall()}
            return 'suspicious' in columns and 'severity' in columns
        except Exception:
            return False

    # =========================================================================
    # Overview & Statistics
    # =========================================================================

    def get_security_overview(self) -> SecurityOverview:
        """Get security dashboard overview stats"""
        with self._get_connection() as conn:
            overview = SecurityOverview()

            # Last successful login
            overview.last_login = self._get_last_login(conn)

            # Failed attempts in last 24 hours
            overview.failed_attempts_24h = self._count_events(
                conn,
                event_type="login_failure",
                hours=24
            )

            # Suspicious events in last 7 days
            overview.suspicious_events_7d = self._count_suspicious_events(conn, days=7)

            # Active sessions
            overview.active_sessions = self._count_active_sessions(conn)

            # Registered devices
            overview.registered_devices = self._count_devices(conn)

            # Blocked IPs
            overview.blocked_ips_count = self._count_blocked_ips(conn)

            # Lockdown status
            lockdown = self.get_lockdown_status()
            overview.lockdown_enabled = lockdown.enabled

            # Unread notifications
            overview.unread_notifications = self._count_unread_notifications(conn)

            # Determine current security state
            overview.current_state = self._determine_security_state(overview)

            return overview

    def _get_last_login(self, conn: sqlite3.Connection) -> Optional[Dict[str, Any]]:
        """Get last successful login info"""
        try:
            # Check if security columns exist
            if self._has_security_columns(conn):
                row = conn.execute("""
                    SELECT id, ip_address,
                           IFNULL(geo_country, '') as geo_country,
                           IFNULL(geo_city, '') as geo_city,
                           IFNULL(user_agent, '') as user_agent,
                           created_at,
                           IFNULL(device_id, '') as device_id,
                           IFNULL(session_id, '') as session_id
                    FROM events.audit_log
                    WHERE action = 'login_success'
                    ORDER BY created_at DESC
                    LIMIT 1
                """).fetchone()
            else:
                # Fallback query without security columns
                row = conn.execute("""
                    SELECT id, ip_address, created_at
                    FROM events.audit_log
                    WHERE action = 'login_success'
                    ORDER BY created_at DESC
                    LIMIT 1
                """).fetchone()

            if row:
                return {
                    "timestamp": row["created_at"],
                    "ip": row["ip_address"],
                    "geo_country": row["geo_country"] if "geo_country" in row.keys() else None,
                    "geo_city": row["geo_city"] if "geo_city" in row.keys() else None,
                    "device_id": row["device_id"] if "device_id" in row.keys() else None,
                    "user_agent": row["user_agent"] if "user_agent" in row.keys() else None
                }
        except Exception as e:
            logger.warning(f"Could not get last login: {e}")
        return None

    def _count_events(self, conn: sqlite3.Connection, event_type: str, hours: int) -> int:
        """Count events of a type within time window"""
        since = datetime.utcnow() - timedelta(hours=hours)
        row = conn.execute("""
            SELECT COUNT(*) as count FROM events.audit_log
            WHERE action = ? AND created_at >= ?
        """, (event_type, since.isoformat())).fetchone()
        return row["count"] if row else 0

    def _count_suspicious_events(self, conn: sqlite3.Connection, days: int) -> int:
        """Count suspicious events within time window"""
        try:
            if not self._has_security_columns(conn):
                return 0  # No suspicious column yet
            since = datetime.utcnow() - timedelta(days=days)
            row = conn.execute("""
                SELECT COUNT(*) as count FROM events.audit_log
                WHERE suspicious = 1 AND created_at >= ?
            """, (since.isoformat(),)).fetchone()
            return row["count"] if row else 0
        except Exception:
            return 0

    def _count_active_sessions(self, conn: sqlite3.Connection) -> int:
        """Count active sessions"""
        try:
            row = conn.execute("""
                SELECT COUNT(*) as count FROM sessions
                WHERE is_active = 1 AND expires_at > ?
            """, (datetime.utcnow().isoformat(),)).fetchone()
            return row["count"] if row else 0
        except Exception:
            return 0

    def _count_devices(self, conn: sqlite3.Connection) -> int:
        """Count registered devices"""
        try:
            row = conn.execute("""
                SELECT COUNT(*) as count FROM devices WHERE is_active = 1
            """).fetchone()
            return row["count"] if row else 0
        except Exception:
            return 0

    def _count_blocked_ips(self, conn: sqlite3.Connection) -> int:
        """Count actively blocked IPs"""
        try:
            row = conn.execute("""
                SELECT COUNT(*) as count FROM blocked_ips
                WHERE is_active = 1 AND (expires_at IS NULL OR expires_at > ?)
            """, (datetime.utcnow().isoformat(),)).fetchone()
            return row["count"] if row else 0
        except Exception:
            return 0

    def _count_unread_notifications(self, conn: sqlite3.Connection) -> int:
        """Count unread/unsent security notifications"""
        try:
            row = conn.execute("""
                SELECT COUNT(*) as count FROM security_notifications WHERE sent = 0
            """).fetchone()
            return row["count"] if row else 0
        except Exception:
            return 0

    def _determine_security_state(self, overview: SecurityOverview) -> str:
        """Determine overall security state based on metrics"""
        if overview.lockdown_enabled:
            return "lockdown"
        if overview.failed_attempts_24h >= 10 or overview.suspicious_events_7d >= 5:
            return "critical"
        if overview.failed_attempts_24h >= 3 or overview.suspicious_events_7d >= 1:
            return "warning"
        return "secure"

    # =========================================================================
    # Audit Events
    # =========================================================================

    def get_audit_events(
        self,
        filters: Optional[EventFilters] = None,
        page: int = 1,
        limit: int = 50
    ) -> PaginatedEvents:
        """Get paginated audit events with optional filters"""
        if filters is None:
            filters = EventFilters()

        try:
            with self._get_connection() as conn:
                # Check if security columns exist
                has_security_cols = self._has_security_columns(conn)

                # Build WHERE clause
                conditions = []
                params = []

                if filters.event_types:
                    placeholders = ",".join("?" * len(filters.event_types))
                    conditions.append(f"action IN ({placeholders})")
                    params.extend(filters.event_types)

                # Only add security-column filters if columns exist
                if has_security_cols:
                    if filters.severity:
                        conditions.append("severity = ?")
                        params.append(filters.severity)

                    if filters.suspicious_only:
                        conditions.append("suspicious = 1")

                    if filters.device_id:
                        conditions.append("device_id = ?")
                        params.append(filters.device_id)

                if filters.date_from:
                    conditions.append("created_at >= ?")
                    params.append(filters.date_from.isoformat())

                if filters.date_to:
                    conditions.append("created_at <= ?")
                    params.append(filters.date_to.isoformat())

                if filters.ip_address:
                    conditions.append("ip_address = ?")
                    params.append(filters.ip_address)

                where_clause = " AND ".join(conditions) if conditions else "1=1"

                # Count total
                count_row = conn.execute(
                    f"SELECT COUNT(*) as count FROM events.audit_log WHERE {where_clause}",
                    params
                ).fetchone()
                total = count_row["count"] if count_row else 0

                # Fetch page with appropriate columns
                offset = (page - 1) * limit
                if has_security_cols:
                    rows = conn.execute(f"""
                        SELECT id, action AS event_type, ip_address, created_at,
                               IFNULL(severity, 'info') as severity,
                               IFNULL(suspicious, 0) as suspicious,
                               IFNULL(rules_triggered, '[]') as rules_triggered,
                               user_agent, user_id, session_id, device_id,
                               details, geo_country, geo_city
                        FROM events.audit_log
                        WHERE {where_clause}
                        ORDER BY created_at DESC
                        LIMIT ? OFFSET ?
                    """, params + [limit, offset]).fetchall()
                else:
                    # Fallback query with only base columns
                    rows = conn.execute(f"""
                        SELECT id, action AS event_type, ip_address, created_at,
                               'info' as severity, 0 as suspicious, '[]' as rules_triggered,
                               NULL as user_agent, NULL as user_id, NULL as session_id,
                               NULL as device_id, details, NULL as geo_country, NULL as geo_city
                        FROM events.audit_log
                        WHERE {where_clause}
                        ORDER BY created_at DESC
                        LIMIT ? OFFSET ?
                    """, params + [limit, offset]).fetchall()

                events = []
                for row in rows:
                    # Defensive JSON parsing for rules_triggered
                    try:
                        rules_str = row["rules_triggered"]
                        rules = json.loads(rules_str) if rules_str and rules_str != 'null' else []
                    except (json.JSONDecodeError, TypeError):
                        rules = []

                    # Handle potential None values defensively
                    events.append(AuditEventRecord(
                        id=row["id"],
                        event_type=row["event_type"] or "unknown",
                        ip_address=row["ip_address"] or "unknown",
                        timestamp=row["created_at"] or "",
                        severity=row["severity"] or "info",
                        suspicious=bool(row["suspicious"]) if row["suspicious"] is not None else False,
                        rules_triggered=rules,
                        user_agent=row["user_agent"],
                        user_id=row["user_id"],
                        session_id=row["session_id"],
                        device_id=row["device_id"],
                        details=row["details"],
                        geo_country=row["geo_country"],
                        geo_city=row["geo_city"]
                    ))

                return PaginatedEvents(
                    events=events,
                    total=total,
                    page=page,
                    limit=limit,
                    has_more=(offset + len(events)) < total
                )
        except Exception as e:
            logger.error(f"Error in get_audit_events: {e}", exc_info=True)
            # Return empty result on error rather than crashing
            return PaginatedEvents(events=[], total=0, page=page, limit=limit, has_more=False)

    def get_suspicious_events(self, limit: int = 50) -> List[AuditEventRecord]:
        """Get recent suspicious events"""
        filters = EventFilters(suspicious_only=True)
        result = self.get_audit_events(filters=filters, page=1, limit=limit)
        return result.events

    def mark_event_reviewed(self, event_id: int) -> bool:
        """Mark a suspicious event as reviewed (clear suspicious flag)"""
        with self._get_connection() as conn:
            cursor = conn.execute("""
                UPDATE events.audit_log SET suspicious = 0 WHERE id = ?
            """, (event_id,))
            conn.commit()
            return cursor.rowcount > 0

    # =========================================================================
    # Devices & Sessions
    # =========================================================================

    def get_devices_with_security_info(self) -> List[DeviceSecurityInfo]:
        """Get all devices with security information"""
        with self._get_connection() as conn:
            try:
                rows = conn.execute("""
                    SELECT id, name, trust_level, last_seen_at, last_known_ip,
                           last_known_geo, failed_auth_attempts, is_active, created_at
                    FROM devices
                    ORDER BY last_seen_at DESC NULLS LAST
                """).fetchall()

                devices = []
                for row in rows:
                    devices.append(DeviceSecurityInfo(
                        id=row["id"],
                        name=row["name"],
                        trust_level=row["trust_level"] or "new",
                        last_seen_at=row["last_seen_at"],
                        last_known_ip=row["last_known_ip"],
                        last_known_geo=row["last_known_geo"],
                        failed_auth_attempts=row["failed_auth_attempts"] or 0,
                        is_active=bool(row["is_active"]),
                        created_at=row["created_at"]
                    ))
                return devices
            except Exception as e:
                logger.warning(f"Could not fetch devices: {e}")
                return []

    def update_device_trust_level(self, device_id: str, trust_level: str) -> bool:
        """Update device trust level"""
        valid_levels = ("new", "trusted", "suspicious", "blocked")
        if trust_level not in valid_levels:
            raise ValueError(f"Invalid trust level. Must be one of: {valid_levels}")

        with self._get_connection() as conn:
            cursor = conn.execute("""
                UPDATE devices SET trust_level = ? WHERE id = ?
            """, (trust_level, device_id))
            conn.commit()

            if cursor.rowcount > 0:
                logger.info(f"Updated device {device_id} trust level to {trust_level}")
                return True
            return False

    def get_active_sessions(self, current_session_id: Optional[str] = None) -> List[SessionInfo]:
        """Get all active sessions"""
        with self._get_connection() as conn:
            try:
                rows = conn.execute("""
                    SELECT s.id, s.user_id, s.device_id, s.ip_address, s.user_agent,
                           s.geo_country, s.geo_city, s.created_at, s.last_activity, s.expires_at,
                           d.name as device_name
                    FROM sessions s
                    LEFT JOIN devices d ON s.device_id = d.id
                    WHERE s.is_active = 1 AND s.expires_at > ?
                    ORDER BY s.last_activity DESC
                """, (datetime.utcnow().isoformat(),)).fetchall()

                sessions = []
                for row in rows:
                    sessions.append(SessionInfo(
                        id=row["id"],
                        user_id=row["user_id"],
                        device_id=row["device_id"],
                        device_name=row["device_name"],
                        ip_address=row["ip_address"],
                        user_agent=row["user_agent"],
                        geo_country=row["geo_country"],
                        geo_city=row["geo_city"],
                        created_at=row["created_at"],
                        last_activity=row["last_activity"],
                        expires_at=row["expires_at"],
                        is_current=(row["id"] == current_session_id) if current_session_id else False
                    ))
                return sessions
            except Exception as e:
                logger.warning(f"Could not fetch sessions: {e}")
                return []

    def revoke_session(self, session_id: str) -> bool:
        """Revoke a specific session"""
        with self._get_connection() as conn:
            cursor = conn.execute("""
                UPDATE sessions SET is_active = 0 WHERE id = ?
            """, (session_id,))
            conn.commit()

            if cursor.rowcount > 0:
                logger.info(f"Revoked session {session_id}")
                return True
            return False

    def revoke_all_sessions_except(self, current_session_id: str) -> int:
        """Revoke all sessions except the current one"""
        with self._get_connection() as conn:
            cursor = conn.execute("""
                UPDATE sessions SET is_active = 0
                WHERE is_active = 1 AND id != ?
            """, (current_session_id,))
            conn.commit()

            count = cursor.rowcount
            logger.info(f"Revoked {count} sessions (kept {current_session_id})")
            return count

    # =========================================================================
    # Security Rules / Settings
    # =========================================================================

    def get_security_rules(self) -> List[SecurityRule]:
        """Get all security rules with their configuration"""
        with self._get_connection() as conn:
            try:
                rows = conn.execute("""
                    SELECT id, name, rule_type, description, threshold_value,
                           threshold_window, enabled, severity, action
                    FROM security_rules
                    ORDER BY severity DESC, name
                """).fetchall()

                rules = []
                for row in rows:
                    rules.append(SecurityRule(
                        id=row["id"],
                        name=row["name"],
                        rule_type=row["rule_type"],
                        description=row["description"],
                        threshold_value=row["threshold_value"],
                        threshold_window=row["threshold_window"],
                        enabled=bool(row["enabled"]),
                        severity=row["severity"] or "warning",
                        action=row["action"] or "flag"
                    ))
                return rules
            except Exception as e:
                logger.warning(f"Could not fetch security rules: {e}")
                return []

    def update_rule(
        self,
        rule_id: str,
        enabled: Optional[bool] = None,
        threshold_value: Optional[int] = None,
        threshold_window: Optional[int] = None
    ) -> bool:
        """Update security rule settings"""
        updates = []
        params = []

        if enabled is not None:
            updates.append("enabled = ?")
            params.append(int(enabled))

        if threshold_value is not None:
            updates.append("threshold_value = ?")
            params.append(threshold_value)

        if threshold_window is not None:
            updates.append("threshold_window = ?")
            params.append(threshold_window)

        if not updates:
            return False

        updates.append("updated_at = CURRENT_TIMESTAMP")
        params.append(rule_id)

        with self._get_connection() as conn:
            cursor = conn.execute(f"""
                UPDATE security_rules SET {", ".join(updates)} WHERE id = ?
            """, params)
            conn.commit()

            if cursor.rowcount > 0:
                logger.info(f"Updated security rule {rule_id}")
                return True
            return False

    # =========================================================================
    # Lockdown Management
    # =========================================================================

    def get_lockdown_status(self) -> LockdownStatus:
        """Get current lockdown status"""
        with self._get_connection() as conn:
            try:
                row = conn.execute("""
                    SELECT enabled, whitelist_ips, whitelist_devices, enabled_at,
                           enabled_by, duration_minutes, expires_at, reason
                    FROM lockdown_config WHERE id = 1
                """).fetchone()

                if row:
                    # Check if lockdown expired
                    if row["expires_at"]:
                        expires = datetime.fromisoformat(row["expires_at"])
                        if expires < datetime.utcnow():
                            # Lockdown expired, disable it
                            self.disable_lockdown()
                            return LockdownStatus(enabled=False)

                    return LockdownStatus(
                        enabled=bool(row["enabled"]),
                        whitelist_ips=json.loads(row["whitelist_ips"] or "[]"),
                        whitelist_devices=json.loads(row["whitelist_devices"] or "[]"),
                        enabled_at=row["enabled_at"],
                        enabled_by=row["enabled_by"],
                        duration_minutes=row["duration_minutes"],
                        expires_at=row["expires_at"],
                        reason=row["reason"]
                    )
                return LockdownStatus()
            except Exception as e:
                logger.warning(f"Could not fetch lockdown status: {e}")
                return LockdownStatus()

    def enable_lockdown(
        self,
        whitelist_ips: List[str],
        whitelist_devices: List[str],
        reason: str,
        duration_minutes: Optional[int] = None,
        enabled_by: str = "admin"
    ) -> bool:
        """Enable soft lockdown mode"""
        now = datetime.utcnow()
        expires_at = None
        if duration_minutes:
            expires_at = (now + timedelta(minutes=duration_minutes)).isoformat()

        with self._get_connection() as conn:
            conn.execute("""
                INSERT OR REPLACE INTO lockdown_config
                (id, enabled, whitelist_ips, whitelist_devices, enabled_at,
                 enabled_by, duration_minutes, expires_at, reason, updated_at)
                VALUES (1, 1, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
            """, (
                json.dumps(whitelist_ips),
                json.dumps(whitelist_devices),
                now.isoformat(),
                enabled_by,
                duration_minutes,
                expires_at,
                reason
            ))
            conn.commit()

        logger.warning(f"Lockdown enabled by {enabled_by}: {reason}")
        return True

    def disable_lockdown(self) -> bool:
        """Disable lockdown mode"""
        with self._get_connection() as conn:
            conn.execute("""
                UPDATE lockdown_config SET
                    enabled = 0,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = 1
            """)
            conn.commit()

        logger.info("Lockdown disabled")
        return True

    def is_request_allowed(self, ip_address: str, device_id: Optional[str] = None) -> bool:
        """Check if request is allowed (not blocked and passes lockdown)"""
        # Check blocked IPs first
        if self.is_ip_blocked(ip_address):
            return False

        # Check lockdown
        lockdown = self.get_lockdown_status()
        if lockdown.enabled:
            # Check IP whitelist
            if ip_address in lockdown.whitelist_ips:
                return True
            # Check device whitelist
            if device_id and device_id in lockdown.whitelist_devices:
                return True
            # Not whitelisted
            return False

        return True

    # =========================================================================
    # IP Blocking
    # =========================================================================

    def block_ip(
        self,
        ip_address: str,
        reason: str,
        blocked_by: str = "admin",
        expires_hours: Optional[int] = None
    ) -> bool:
        """Block an IP address"""
        expires_at = None
        if expires_hours:
            expires_at = (datetime.utcnow() + timedelta(hours=expires_hours)).isoformat()

        with self._get_connection() as conn:
            conn.execute("""
                INSERT OR REPLACE INTO blocked_ips
                (ip_address, reason, blocked_at, blocked_by, expires_at, is_active)
                VALUES (?, ?, CURRENT_TIMESTAMP, ?, ?, 1)
            """, (ip_address, reason, blocked_by, expires_at))
            conn.commit()

        logger.warning(f"Blocked IP {ip_address}: {reason}")
        return True

    def unblock_ip(self, ip_address: str) -> bool:
        """Unblock an IP address"""
        with self._get_connection() as conn:
            cursor = conn.execute("""
                UPDATE blocked_ips SET is_active = 0 WHERE ip_address = ?
            """, (ip_address,))
            conn.commit()

            if cursor.rowcount > 0:
                logger.info(f"Unblocked IP {ip_address}")
                return True
            return False

    def is_ip_blocked(self, ip_address: str) -> bool:
        """Check if an IP is blocked"""
        with self._get_connection() as conn:
            row = conn.execute("""
                SELECT 1 FROM blocked_ips
                WHERE ip_address = ? AND is_active = 1
                AND (expires_at IS NULL OR expires_at > ?)
            """, (ip_address, datetime.utcnow().isoformat())).fetchone()
            return row is not None

    def get_blocked_ips(self) -> List[BlockedIP]:
        """Get all blocked IPs"""
        with self._get_connection() as conn:
            rows = conn.execute("""
                SELECT ip_address, reason, blocked_at, blocked_by, expires_at, is_active
                FROM blocked_ips
                WHERE is_active = 1
                ORDER BY blocked_at DESC
            """).fetchall()

            return [BlockedIP(
                ip_address=row["ip_address"],
                reason=row["reason"],
                blocked_at=row["blocked_at"],
                blocked_by=row["blocked_by"],
                expires_at=row["expires_at"],
                is_active=bool(row["is_active"])
            ) for row in rows]

    # =========================================================================
    # Export
    # =========================================================================

    def export_audit_log(
        self,
        format: str = "json",
        filters: Optional[EventFilters] = None
    ) -> bytes:
        """Export audit log as JSON or CSV"""
        # Get all events matching filters (no pagination)
        events_result = self.get_audit_events(filters=filters, page=1, limit=10000)
        events = events_result.events

        if format == "csv":
            output = io.StringIO()
            writer = csv.writer(output)

            # Header
            writer.writerow([
                "ID", "Timestamp", "Event Type", "IP Address", "Severity",
                "Suspicious", "Rules Triggered", "Geo Country", "Geo City",
                "Device ID", "Details"
            ])

            # Data
            for event in events:
                writer.writerow([
                    event.id,
                    event.timestamp,
                    event.event_type,
                    event.ip_address,
                    event.severity,
                    event.suspicious,
                    ",".join(event.rules_triggered),
                    event.geo_country,
                    event.geo_city,
                    event.device_id,
                    event.details
                ])

            return output.getvalue().encode("utf-8")
        else:
            # JSON format
            data = {
                "exported_at": datetime.utcnow().isoformat(),
                "total_events": len(events),
                "events": [asdict(event) for event in events]
            }
            return json.dumps(data, indent=2).encode("utf-8")


# Singleton instance
_security_manager: Optional[SecurityManager] = None


def get_security_manager(db_path: str = None) -> SecurityManager:
    """Get or create the singleton SecurityManager instance"""
    global _security_manager
    if _security_manager is None:
        _security_manager = SecurityManager(db_path)
    return _security_manager
