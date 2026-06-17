"""
Security Rules Engine for Archie Security Center
Detects suspicious activity patterns and security threats
"""
import logging
import sqlite3
from abc import ABC, abstractmethod
from datetime import datetime, timedelta
from pathlib import Path
from typing import Optional, List, Dict, Any
from dataclasses import dataclass

from archie_core.db_paths import get_events_db_path, get_state_db_path

logger = logging.getLogger(__name__)


@dataclass
class SecurityRule:
    """Security rule definition"""
    rule_id: str
    name: str
    rule_type: str  # threshold, anomaly, pattern
    description: str
    enabled: bool
    severity: str  # info, warning, critical
    action: str  # flag, block, notify
    threshold_value: Optional[int] = None
    threshold_window: Optional[int] = None  # seconds


class BaseRule(ABC):
    """Base class for security rule implementations.

    Rules query across state.db (devices, security_rules) and events.db
    (audit_log). The connection returned by ``_get_db_connection`` opens
    state.db as main and ATTACHes events.db as the alias ``events``, so
    rules reference ``events.audit_log`` for event queries while
    ``devices``/``security_rules`` remain unqualified.
    """

    def __init__(self, rule: SecurityRule, state_db_path: Path, events_db_path: Path):
        self.rule = rule
        self.state_db_path = state_db_path
        self.events_db_path = events_db_path

    @abstractmethod
    def evaluate(self, event) -> bool:
        """
        Evaluate if this rule is triggered by the event

        Args:
            event: AuditEvent to evaluate

        Returns:
            True if rule is triggered, False otherwise
        """
        pass

    def _get_db_connection(self) -> sqlite3.Connection:
        """state.db open, events.db attached as 'events'."""
        conn = sqlite3.connect(self.state_db_path)
        conn.execute("ATTACH DATABASE ? AS events", (str(self.events_db_path),))
        return conn


class RepeatedFailuresRule(BaseRule):
    """Detects repeated failed login attempts (brute force)"""

    def evaluate(self, event) -> bool:
        """Check for repeated failures from same IP"""
        # Only check on login_failure events
        if event.event_type != "login_failure":
            return False

        conn = self._get_db_connection()
        cursor = conn.cursor()

        try:
            # Count failures from this IP in the time window
            window_start = datetime.utcnow() - timedelta(seconds=self.rule.threshold_window)

            cursor.execute("""
                SELECT COUNT(*) FROM events.audit_log
                WHERE event_type = 'login_failure'
                  AND ip_address = ?
                  AND created_at >= ?
            """, (event.ip_address, window_start.isoformat()))

            count = cursor.fetchone()[0]

            # Triggered if count exceeds threshold
            return count >= self.rule.threshold_value

        except Exception as e:
            logger.error(f"Error evaluating RepeatedFailuresRule: {e}")
            return False
        finally:
            conn.close()


class NewDeviceRule(BaseRule):
    """Flags first-time device logins"""

    def evaluate(self, event) -> bool:
        """Check if this is a new device"""
        # Only check on device_paired and login_success events
        if event.event_type not in ["device_paired", "login_success"]:
            return False

        # If no device_id, can't determine
        if not event.device_id:
            return False

        conn = self._get_db_connection()
        cursor = conn.cursor()

        try:
            # Check if device exists and when it was created
            cursor.execute("""
                SELECT created_at FROM devices
                WHERE id = ?
            """, (event.device_id,))

            result = cursor.fetchone()
            if not result:
                # Device doesn't exist yet - definitely new
                return True

            # Check if device was created very recently (within last 5 minutes)
            created_at = datetime.fromisoformat(result[0])
            age = datetime.utcnow() - created_at
            return age.total_seconds() < 300  # 5 minutes

        except Exception as e:
            logger.error(f"Error evaluating NewDeviceRule: {e}")
            return False
        finally:
            conn.close()


class IPMismatchRule(BaseRule):
    """Detects when a known device connects from a new IP"""

    def evaluate(self, event) -> bool:
        """Check if device IP has changed"""
        # Only check on login_success events
        if event.event_type != "login_success":
            return False

        # Need device_id to check
        if not event.device_id:
            return False

        conn = self._get_db_connection()
        cursor = conn.cursor()

        try:
            # Get device's last known IP
            cursor.execute("""
                SELECT last_known_ip FROM devices
                WHERE id = ?
            """, (event.device_id,))

            result = cursor.fetchone()
            if not result or not result[0]:
                # No previous IP recorded, not a mismatch
                return False

            last_ip = result[0]

            # Check if IP has changed
            if last_ip != event.ip_address:
                logger.info(
                    f"IP mismatch detected for device {event.device_id}: "
                    f"{last_ip} -> {event.ip_address}"
                )
                return True

            return False

        except Exception as e:
            logger.error(f"Error evaluating IPMismatchRule: {e}")
            return False
        finally:
            conn.close()


class GeoAnomalyRule(BaseRule):
    """Detects logins from unexpected countries"""

    def evaluate(self, event) -> bool:
        """Check for geographic anomalies"""
        # Only check on login_success events
        if event.event_type != "login_success":
            return False

        # Skip if no geo data
        if not event.geo_country or event.geo_country == "Unknown":
            return False

        # Skip for private/local networks
        if event.geo_country == "Private Network":
            return False

        conn = self._get_db_connection()
        cursor = conn.cursor()

        try:
            # Get user's typical countries (last 30 days)
            since = datetime.utcnow() - timedelta(days=30)

            cursor.execute("""
                SELECT DISTINCT geo_country
                FROM events.audit_log
                WHERE user_id = ?
                  AND event_type = 'login_success'
                  AND geo_country IS NOT NULL
                  AND geo_country != 'Unknown'
                  AND geo_country != 'Private Network'
                  AND created_at >= ?
            """, (event.user_id, since.isoformat()))

            typical_countries = [row[0] for row in cursor.fetchall()]

            # If we have history and this country is new, flag it
            if typical_countries and event.geo_country not in typical_countries:
                logger.info(
                    f"Geographic anomaly detected: {event.geo_country} "
                    f"(typical: {', '.join(typical_countries)})"
                )
                return True

            return False

        except Exception as e:
            logger.error(f"Error evaluating GeoAnomalyRule: {e}")
            return False
        finally:
            conn.close()


class TokenAbuseRule(BaseRule):
    """Detects use of revoked or expired tokens"""

    def evaluate(self, event) -> bool:
        """Check for token abuse"""
        # Only check on token-related events
        if event.event_type not in ["token_used", "token_revoked"]:
            return False

        # This rule would need token information in event.metadata
        # For now, we'll implement basic detection

        conn = self._get_db_connection()
        cursor = conn.cursor()

        try:
            # Check for recently revoked tokens being used
            if event.event_type == "token_used":
                token_name = event.metadata.get("token_name")
                if not token_name:
                    return False

                # Check if this token was recently revoked
                since = datetime.utcnow() - timedelta(hours=1)
                cursor.execute("""
                    SELECT COUNT(*) FROM events.audit_log
                    WHERE event_type = 'token_revoked'
                      AND details LIKE ?
                      AND created_at >= ?
                """, (f"%{token_name}%", since.isoformat()))

                count = cursor.fetchone()[0]
                return count > 0

            return False

        except Exception as e:
            logger.error(f"Error evaluating TokenAbuseRule: {e}")
            return False
        finally:
            conn.close()


class RuleEngine:
    """
    Evaluates security rules against audit events
    """

    def __init__(
        self,
        state_db_path: Optional[Path] = None,
        events_db_path: Optional[Path] = None,
    ):
        """
        Initialize rule engine

        Args:
            state_db_path: Path to state.db (security_rules + devices live here).
                If None, defaults to get_state_db_path().
            events_db_path: Path to events.db (audit_log lives here).
                If None, defaults to get_events_db_path().
        """
        self.state_db_path = Path(state_db_path) if state_db_path is not None else get_state_db_path()
        self.events_db_path = Path(events_db_path) if events_db_path is not None else get_events_db_path()
        self._rule_cache = None
        self._rule_instances = {}

        logger.info("RuleEngine initialized")

    def evaluate(self, event) -> List[SecurityRule]:
        """
        Evaluate all enabled rules against an event

        Args:
            event: AuditEvent to evaluate

        Returns:
            List of triggered SecurityRule objects
        """
        triggered = []
        rules = self._get_enabled_rules()

        for rule in rules:
            try:
                rule_impl = self._get_rule_implementation(rule)
                if rule_impl and rule_impl.evaluate(event):
                    triggered.append(rule)
                    logger.info(f"Rule triggered: {rule.rule_id} for event {event.event_type}")
            except Exception as e:
                logger.error(f"Error evaluating rule {rule.rule_id}: {e}")

        return triggered

    def _get_enabled_rules(self) -> List[SecurityRule]:
        """Fetch enabled rules from state.db."""
        conn = sqlite3.connect(self.state_db_path)
        cursor = conn.cursor()

        try:
            cursor.execute("""
                SELECT id, name, rule_type, description, enabled, severity, action,
                       threshold_value, threshold_window
                FROM security_rules
                WHERE enabled = 1
            """)

            rules = []
            for row in cursor.fetchall():
                rules.append(SecurityRule(
                    rule_id=row[0],
                    name=row[1],
                    rule_type=row[2],
                    description=row[3],
                    enabled=bool(row[4]),
                    severity=row[5],
                    action=row[6],
                    threshold_value=row[7],
                    threshold_window=row[8]
                ))

            return rules

        finally:
            conn.close()

    def _get_rule_implementation(self, rule: SecurityRule) -> Optional[BaseRule]:
        """Get rule implementation instance"""
        # Cache rule instances
        if rule.rule_id in self._rule_instances:
            return self._rule_instances[rule.rule_id]

        # Map rule IDs to implementations
        rule_classes = {
            "repeated_failures": RepeatedFailuresRule,
            "new_device": NewDeviceRule,
            "ip_mismatch": IPMismatchRule,
            "geo_anomaly": GeoAnomalyRule,
            "token_abuse": TokenAbuseRule,
        }

        rule_class = rule_classes.get(rule.rule_id)
        if rule_class:
            instance = rule_class(rule, self.state_db_path, self.events_db_path)
            self._rule_instances[rule.rule_id] = instance
            return instance

        logger.warning(f"No implementation found for rule: {rule.rule_id}")
        return None

    def reload_rules(self):
        """Clear rule cache to force reload from database"""
        self._rule_cache = None
        self._rule_instances = {}
        logger.info("Security rules reloaded")
