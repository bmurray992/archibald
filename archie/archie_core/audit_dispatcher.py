"""
Audit Event Dispatcher for Archie Security Center
Handles logging, enrichment, and security rule evaluation of all security events
"""
import logging
import sqlite3
import json
from datetime import datetime
from pathlib import Path
from typing import Optional, List, Dict, Any
from dataclasses import dataclass, field, asdict

from archie_core.geoip_service import get_geoip_service, GeoLocation
from archie_core.db_paths import get_events_db_path

logger = logging.getLogger(__name__)


@dataclass
class AuditEvent:
    """Security audit event with all tracking fields"""
    # Core event data
    event_type: str  # login_success, login_failure, token_created, etc.
    ip_address: str
    user_agent: Optional[str] = None

    # User/session data
    user_id: Optional[int] = 1  # Default to admin user
    session_id: Optional[str] = None
    device_id: Optional[str] = None

    # Event details
    details: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)

    # GeoIP data (will be auto-filled)
    geo_country: Optional[str] = None
    geo_city: Optional[str] = None

    # Security assessment (will be auto-filled)
    severity: str = "info"  # info, warning, critical
    suspicious: bool = False
    rules_triggered: List[str] = field(default_factory=list)

    # Timestamp
    timestamp: Optional[datetime] = None

    def __post_init__(self):
        """Set timestamp if not provided"""
        if self.timestamp is None:
            self.timestamp = datetime.utcnow()


class AuditDispatcher:
    """
    Dispatches audit events with automatic GeoIP enrichment and security rule evaluation
    """

    def __init__(self, db_path: Optional[Path] = None):
        """
        Initialize audit dispatcher

        Args:
            db_path: Path to database. If None, uses default location.
        """
        if db_path is None:
            db_path = get_events_db_path()

        self.db_path = Path(db_path)
        self.geoip = get_geoip_service()

        # Import security rules engine (late import to avoid circular dependency)
        from archie_core.security_rules import RuleEngine
        # RuleEngine queries security_rules + devices from state.db (default)
        # and audit_log from this dispatcher's events.db path.
        self.rule_engine = RuleEngine(events_db_path=self.db_path)

        logger.info("AuditDispatcher initialized")

    def log_event(self, event: AuditEvent) -> int:
        """
        Log an audit event with automatic enrichment and rule evaluation

        Args:
            event: AuditEvent to log

        Returns:
            Event ID in database
        """
        # 1. Enrich with GeoIP data
        self._enrich_geolocation(event)

        # 2. Run security rules
        self._evaluate_security_rules(event)

        # 3. Write to database
        event_id = self._write_to_database(event)

        # 4. Trigger notifications if suspicious
        if event.suspicious:
            self._create_notification(event_id, event)

        logger.debug(
            f"Audit event logged: {event.event_type} from {event.ip_address} "
            f"(suspicious={event.suspicious}, severity={event.severity})"
        )

        return event_id

    def _enrich_geolocation(self, event: AuditEvent):
        """Add GeoIP data to event"""
        try:
            geo = self.geoip.lookup(event.ip_address)
            event.geo_country = geo.country
            event.geo_city = geo.city
        except Exception as e:
            logger.warning(f"Failed to enrich GeoIP for {event.ip_address}: {e}")
            event.geo_country = "Unknown"
            event.geo_city = None

    def _evaluate_security_rules(self, event: AuditEvent):
        """Run security rules and update event assessment"""
        try:
            triggered_rules = self.rule_engine.evaluate(event)

            if triggered_rules:
                event.rules_triggered = [rule.rule_id for rule in triggered_rules]
                event.suspicious = True

                # Set severity to highest rule severity
                severities = [rule.severity for rule in triggered_rules]
                if "critical" in severities:
                    event.severity = "critical"
                elif "warning" in severities:
                    event.severity = "warning"
                else:
                    event.severity = "info"
        except Exception as e:
            logger.error(f"Failed to evaluate security rules: {e}")

    def _write_to_database(self, event: AuditEvent) -> int:
        """Write event to audit_log table"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()

        # Derive action and status from event_type for legacy schema compatibility
        action = "auth" if "login" in event.event_type or "token" in event.event_type else "access"
        status = "success" if "success" in event.event_type or "created" in event.event_type else "failure"

        try:
            cursor.execute("""
                INSERT INTO audit_log (
                    event_type, ip_address, user_agent, user_id, session_id,
                    details, severity, geo_country, geo_city,
                    suspicious, rules_triggered, created_at, action, status
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                event.event_type,
                event.ip_address,
                event.user_agent,
                event.user_id,
                event.session_id,
                event.details,
                event.severity,
                event.geo_country,
                event.geo_city,
                int(event.suspicious),
                json.dumps(event.rules_triggered),
                event.timestamp.isoformat() if event.timestamp else datetime.utcnow().isoformat(),
                action,
                status
            ))

            event_id = cursor.lastrowid
            conn.commit()
            return event_id

        except Exception as e:
            conn.rollback()
            logger.error(f"Failed to write audit event to database: {e}")
            raise
        finally:
            conn.close()

    def _create_notification(self, event_id: int, event: AuditEvent):
        """Create security notification for suspicious event"""
        conn = sqlite3.connect(self.db_path)
        cursor = conn.cursor()

        try:
            # Build notification message
            location = f"{event.geo_city}, {event.geo_country}" if event.geo_city else event.geo_country
            title = self._get_notification_title(event)
            message = self._get_notification_message(event, location)

            cursor.execute("""
                INSERT INTO security_notifications (
                    event_id, notification_type, severity, title, message, sent
                ) VALUES (?, ?, ?, ?, ?, ?)
            """, (
                event_id,
                "in_app",  # Default to in-app notification
                event.severity,
                title,
                message,
                0  # Not sent yet
            ))

            conn.commit()
            logger.info(f"Created security notification for event {event_id}")

        except Exception as e:
            conn.rollback()
            logger.error(f"Failed to create notification: {e}")
        finally:
            conn.close()

    def _get_notification_title(self, event: AuditEvent) -> str:
        """Generate notification title based on event type"""
        titles = {
            "login_failure": "Failed Login Attempt",
            "login_success": "Successful Login from New Location",
            "new_device": "New Device Detected",
            "ip_mismatch": "Device Login from New Location",
            "geo_anomaly": "Unusual Geographic Activity",
            "token_abuse": "Suspicious Token Activity",
        }
        return titles.get(event.event_type, "Security Alert")

    def _get_notification_message(self, event: AuditEvent, location: str) -> str:
        """Generate notification message"""
        if event.event_type == "login_failure":
            return f"Failed login attempt from {event.ip_address} ({location})"
        elif event.event_type == "new_device":
            return f"New device registered from {location}"
        elif event.event_type == "ip_mismatch":
            return f"Known device connected from new location: {location}"
        elif event.event_type == "geo_anomaly":
            return f"Unusual login from {location}"
        else:
            return f"Security event: {event.event_type} from {event.ip_address} ({location})"


# Singleton instance
_audit_dispatcher: Optional[AuditDispatcher] = None


def get_audit_dispatcher() -> AuditDispatcher:
    """Get or create the singleton audit dispatcher instance"""
    global _audit_dispatcher
    if _audit_dispatcher is None:
        _audit_dispatcher = AuditDispatcher()
    return _audit_dispatcher


def log_audit_event(
    event_type: str,
    ip_address: str,
    user_agent: Optional[str] = None,
    user_id: Optional[int] = 1,
    session_id: Optional[str] = None,
    device_id: Optional[str] = None,
    details: Optional[str] = None,
    **metadata
) -> int:
    """
    Convenience function to log an audit event

    Args:
        event_type: Type of event (login_success, login_failure, etc.)
        ip_address: IP address of request
        user_agent: User agent string
        user_id: User ID (default 1 for admin)
        session_id: Session ID
        device_id: Device ID
        details: Additional details
        **metadata: Additional metadata as keyword arguments

    Returns:
        Event ID in database
    """
    event = AuditEvent(
        event_type=event_type,
        ip_address=ip_address,
        user_agent=user_agent,
        user_id=user_id,
        session_id=session_id,
        device_id=device_id,
        details=details,
        metadata=metadata
    )

    dispatcher = get_audit_dispatcher()
    return dispatcher.log_event(event)
