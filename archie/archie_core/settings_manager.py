"""
Archie's Settings Manager - User preferences and configuration management
"""
import sqlite3
import json
import logging
from datetime import datetime
from typing import Dict, Any, Optional, List
from pathlib import Path
from dataclasses import dataclass, asdict, field

logger = logging.getLogger(__name__)


@dataclass
class AccountSettings:
    """Account-related settings"""
    display_name: Optional[str] = None
    avatar_url: Optional[str] = None
    timezone: str = "UTC"
    language: str = "en"


@dataclass
class AppearanceSettings:
    """Appearance and theme settings"""
    theme_mode: str = "dark"  # 'dark', 'light', 'system'
    accent_color: str = "purple"
    density: str = "comfortable"  # 'cozy', 'comfortable', 'compact'
    reduce_motion: bool = False
    high_contrast: bool = False


@dataclass
class NotificationSettings:
    """Notification preferences"""
    email_enabled: bool = True
    in_app_enabled: bool = True
    backup_failures: bool = True
    backup_success: bool = False
    low_storage: bool = True
    security_alerts: bool = True
    system_updates: bool = True
    quiet_hours_start: Optional[str] = None  # HH:MM
    quiet_hours_end: Optional[str] = None
    digest_frequency: str = "weekly"  # 'daily', 'weekly', 'monthly', 'never'
    digest_time: str = "09:00"


@dataclass
class PrivacySettings:
    """Data and privacy settings"""
    analytics_opt_in: bool = True
    personalization_opt_in: bool = True
    data_retention_days: int = 365


@dataclass
class AdvancedSettings:
    """Advanced/developer settings"""
    debug_mode: bool = False
    logging_level: str = "normal"  # 'normal', 'verbose', 'debug'
    experimental_features: Dict[str, bool] = field(default_factory=dict)


@dataclass
class UserSettings:
    """Complete user settings object"""
    user_id: int
    account: AccountSettings = field(default_factory=AccountSettings)
    appearance: AppearanceSettings = field(default_factory=AppearanceSettings)
    notifications: NotificationSettings = field(default_factory=NotificationSettings)
    privacy: PrivacySettings = field(default_factory=PrivacySettings)
    advanced: AdvancedSettings = field(default_factory=AdvancedSettings)
    updated_at: Optional[str] = None


class SettingsManager:
    """
    Archie's settings management system - handles user preferences
    """

    def __init__(self, db_path: str = None):
        if db_path is None:
            base_dir = Path(__file__).parent.parent
            db_path = base_dir / "database" / "memory.db"

        self.db_path = Path(db_path)
        self._ensure_tables()

    def _ensure_tables(self):
        """Ensure settings tables exist"""
        with sqlite3.connect(self.db_path) as conn:
            conn.execute("PRAGMA foreign_keys = ON")

            # Create user_settings table if not exists
            conn.execute("""
                CREATE TABLE IF NOT EXISTS user_settings (
                    user_id INTEGER PRIMARY KEY,
                    display_name TEXT,
                    avatar_url TEXT,
                    timezone TEXT DEFAULT 'UTC',
                    language TEXT DEFAULT 'en',
                    theme_mode TEXT DEFAULT 'dark',
                    accent_color TEXT DEFAULT 'purple',
                    density TEXT DEFAULT 'comfortable',
                    reduce_motion BOOLEAN DEFAULT FALSE,
                    high_contrast BOOLEAN DEFAULT FALSE,
                    notifications_json TEXT DEFAULT '{}',
                    quiet_hours_start TEXT,
                    quiet_hours_end TEXT,
                    digest_frequency TEXT DEFAULT 'weekly',
                    digest_time TEXT DEFAULT '09:00',
                    analytics_opt_in BOOLEAN DEFAULT TRUE,
                    personalization_opt_in BOOLEAN DEFAULT TRUE,
                    data_retention_days INTEGER DEFAULT 365,
                    debug_mode BOOLEAN DEFAULT FALSE,
                    logging_level TEXT DEFAULT 'normal',
                    experimental_features_json TEXT DEFAULT '{}',
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
                )
            """)
            conn.commit()

    def _get_connection(self) -> sqlite3.Connection:
        """Get a database connection with row factory"""
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def get_settings(self, user_id: int) -> UserSettings:
        """Get all settings for a user, creating defaults if needed"""
        with self._get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM user_settings WHERE user_id = ?",
                (user_id,)
            ).fetchone()

            if row is None:
                # Create default settings for user
                self._create_default_settings(conn, user_id)
                row = conn.execute(
                    "SELECT * FROM user_settings WHERE user_id = ?",
                    (user_id,)
                ).fetchone()

            return self._row_to_settings(row)

    def _create_default_settings(self, conn: sqlite3.Connection, user_id: int):
        """Create default settings for a new user"""
        # Get user info for display name (gracefully handle missing users table)
        display_name = None
        try:
            user_row = conn.execute(
                "SELECT full_name, username FROM users WHERE id = ?",
                (user_id,)
            ).fetchone()
            if user_row:
                display_name = user_row['full_name'] or user_row['username']
        except Exception:
            # Users table may not exist or user not found - use default
            pass

        default_notifications = {
            "email_enabled": True,
            "in_app_enabled": True,
            "backup_failures": True,
            "backup_success": False,
            "low_storage": True,
            "security_alerts": True,
            "system_updates": True
        }

        conn.execute("""
            INSERT INTO user_settings (user_id, display_name, notifications_json)
            VALUES (?, ?, ?)
        """, (user_id, display_name, json.dumps(default_notifications)))
        conn.commit()
        logger.info(f"Created default settings for user {user_id}")

    def _row_to_settings(self, row: sqlite3.Row) -> UserSettings:
        """Convert database row to UserSettings object"""
        notifications_data = json.loads(row['notifications_json'] or '{}')
        experimental_data = json.loads(row['experimental_features_json'] or '{}')

        return UserSettings(
            user_id=row['user_id'],
            account=AccountSettings(
                display_name=row['display_name'],
                avatar_url=row['avatar_url'],
                timezone=row['timezone'] or 'UTC',
                language=row['language'] or 'en'
            ),
            appearance=AppearanceSettings(
                theme_mode=row['theme_mode'] or 'dark',
                accent_color=row['accent_color'] or 'purple',
                density=row['density'] or 'comfortable',
                reduce_motion=bool(row['reduce_motion']),
                high_contrast=bool(row['high_contrast'])
            ),
            notifications=NotificationSettings(
                email_enabled=notifications_data.get('email_enabled', True),
                in_app_enabled=notifications_data.get('in_app_enabled', True),
                backup_failures=notifications_data.get('backup_failures', True),
                backup_success=notifications_data.get('backup_success', False),
                low_storage=notifications_data.get('low_storage', True),
                security_alerts=notifications_data.get('security_alerts', True),
                system_updates=notifications_data.get('system_updates', True),
                quiet_hours_start=row['quiet_hours_start'],
                quiet_hours_end=row['quiet_hours_end'],
                digest_frequency=row['digest_frequency'] or 'weekly',
                digest_time=row['digest_time'] or '09:00'
            ),
            privacy=PrivacySettings(
                analytics_opt_in=bool(row['analytics_opt_in']),
                personalization_opt_in=bool(row['personalization_opt_in']),
                data_retention_days=row['data_retention_days'] or 365
            ),
            advanced=AdvancedSettings(
                debug_mode=bool(row['debug_mode']),
                logging_level=row['logging_level'] or 'normal',
                experimental_features=experimental_data
            ),
            updated_at=row['updated_at']
        )

    def update_account(self, user_id: int, updates: Dict[str, Any]) -> AccountSettings:
        """Update account settings"""
        allowed_fields = {'display_name', 'avatar_url', 'timezone', 'language'}
        filtered = {k: v for k, v in updates.items() if k in allowed_fields}

        if not filtered:
            return self.get_settings(user_id).account

        set_clause = ', '.join(f"{k} = ?" for k in filtered.keys())
        values = list(filtered.values()) + [user_id]

        with self._get_connection() as conn:
            # Ensure settings row exists
            self.get_settings(user_id)

            conn.execute(f"""
                UPDATE user_settings SET {set_clause}, updated_at = CURRENT_TIMESTAMP
                WHERE user_id = ?
            """, values)
            conn.commit()

        logger.info(f"Updated account settings for user {user_id}: {list(filtered.keys())}")
        return self.get_settings(user_id).account

    def update_appearance(self, user_id: int, updates: Dict[str, Any]) -> AppearanceSettings:
        """Update appearance settings"""
        allowed_fields = {'theme_mode', 'accent_color', 'density', 'reduce_motion', 'high_contrast'}
        filtered = {k: v for k, v in updates.items() if k in allowed_fields}

        # Validate theme_mode
        if 'theme_mode' in filtered and filtered['theme_mode'] not in ('dark', 'light', 'system'):
            raise ValueError("Invalid theme_mode. Must be 'dark', 'light', or 'system'")

        # Validate density
        if 'density' in filtered and filtered['density'] not in ('cozy', 'comfortable', 'compact'):
            raise ValueError("Invalid density. Must be 'cozy', 'comfortable', or 'compact'")

        if not filtered:
            return self.get_settings(user_id).appearance

        set_clause = ', '.join(f"{k} = ?" for k in filtered.keys())
        values = list(filtered.values()) + [user_id]

        with self._get_connection() as conn:
            self.get_settings(user_id)
            conn.execute(f"""
                UPDATE user_settings SET {set_clause}, updated_at = CURRENT_TIMESTAMP
                WHERE user_id = ?
            """, values)
            conn.commit()

        logger.info(f"Updated appearance settings for user {user_id}: {list(filtered.keys())}")
        return self.get_settings(user_id).appearance

    def update_notifications(self, user_id: int, updates: Dict[str, Any]) -> NotificationSettings:
        """Update notification settings"""
        # Separate JSON fields from column fields
        json_fields = {
            'email_enabled', 'in_app_enabled', 'backup_failures', 'backup_success',
            'low_storage', 'security_alerts', 'system_updates'
        }
        column_fields = {'quiet_hours_start', 'quiet_hours_end', 'digest_frequency', 'digest_time'}

        with self._get_connection() as conn:
            current = self.get_settings(user_id)

            # Update JSON fields
            json_updates = {k: v for k, v in updates.items() if k in json_fields}
            if json_updates:
                current_json = {
                    'email_enabled': current.notifications.email_enabled,
                    'in_app_enabled': current.notifications.in_app_enabled,
                    'backup_failures': current.notifications.backup_failures,
                    'backup_success': current.notifications.backup_success,
                    'low_storage': current.notifications.low_storage,
                    'security_alerts': current.notifications.security_alerts,
                    'system_updates': current.notifications.system_updates
                }
                current_json.update(json_updates)
                conn.execute("""
                    UPDATE user_settings SET notifications_json = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE user_id = ?
                """, (json.dumps(current_json), user_id))

            # Update column fields
            column_updates = {k: v for k, v in updates.items() if k in column_fields}
            if column_updates:
                set_clause = ', '.join(f"{k} = ?" for k in column_updates.keys())
                values = list(column_updates.values()) + [user_id]
                conn.execute(f"""
                    UPDATE user_settings SET {set_clause}, updated_at = CURRENT_TIMESTAMP
                    WHERE user_id = ?
                """, values)

            conn.commit()

        logger.info(f"Updated notification settings for user {user_id}")
        return self.get_settings(user_id).notifications

    def update_privacy(self, user_id: int, updates: Dict[str, Any]) -> PrivacySettings:
        """Update privacy settings"""
        allowed_fields = {'analytics_opt_in', 'personalization_opt_in', 'data_retention_days'}
        filtered = {k: v for k, v in updates.items() if k in allowed_fields}

        if not filtered:
            return self.get_settings(user_id).privacy

        set_clause = ', '.join(f"{k} = ?" for k in filtered.keys())
        values = list(filtered.values()) + [user_id]

        with self._get_connection() as conn:
            self.get_settings(user_id)
            conn.execute(f"""
                UPDATE user_settings SET {set_clause}, updated_at = CURRENT_TIMESTAMP
                WHERE user_id = ?
            """, values)
            conn.commit()

        logger.info(f"Updated privacy settings for user {user_id}: {list(filtered.keys())}")
        return self.get_settings(user_id).privacy

    def update_advanced(self, user_id: int, updates: Dict[str, Any]) -> AdvancedSettings:
        """Update advanced settings"""
        column_fields = {'debug_mode', 'logging_level'}

        with self._get_connection() as conn:
            current = self.get_settings(user_id)

            # Update column fields
            column_updates = {k: v for k, v in updates.items() if k in column_fields}
            if column_updates:
                # Validate logging_level
                if 'logging_level' in column_updates:
                    if column_updates['logging_level'] not in ('normal', 'verbose', 'debug'):
                        raise ValueError("Invalid logging_level")

                set_clause = ', '.join(f"{k} = ?" for k in column_updates.keys())
                values = list(column_updates.values()) + [user_id]
                conn.execute(f"""
                    UPDATE user_settings SET {set_clause}, updated_at = CURRENT_TIMESTAMP
                    WHERE user_id = ?
                """, values)

            # Update experimental features JSON
            if 'experimental_features' in updates:
                current_features = current.advanced.experimental_features.copy()
                current_features.update(updates['experimental_features'])
                conn.execute("""
                    UPDATE user_settings SET experimental_features_json = ?, updated_at = CURRENT_TIMESTAMP
                    WHERE user_id = ?
                """, (json.dumps(current_features), user_id))

            conn.commit()

        logger.info(f"Updated advanced settings for user {user_id}")
        return self.get_settings(user_id).advanced

    def to_dict(self, settings: UserSettings) -> Dict[str, Any]:
        """Convert UserSettings to dictionary for JSON serialization"""
        return {
            'user_id': settings.user_id,
            'account': asdict(settings.account),
            'appearance': asdict(settings.appearance),
            'notifications': asdict(settings.notifications),
            'privacy': asdict(settings.privacy),
            'advanced': asdict(settings.advanced),
            'updated_at': settings.updated_at
        }


# Singleton instance
_settings_manager: Optional[SettingsManager] = None


def get_settings_manager(db_path: str = None) -> SettingsManager:
    """Get or create the singleton SettingsManager instance"""
    global _settings_manager
    if _settings_manager is None:
        _settings_manager = SettingsManager(db_path)
    return _settings_manager
