"""
Settings endpoints for ArchieOS
Handles user preferences and configuration persistence
"""
import logging
from typing import Optional, Dict, Any

from fastapi import APIRouter, HTTPException, Depends, Request, UploadFile, File
from pydantic import BaseModel, Field

from archie_core.settings_manager import (
    get_settings_manager,
    SettingsManager,
    UserSettings,
    AccountSettings,
    AppearanceSettings,
    NotificationSettings,
    PrivacySettings,
    AdvancedSettings
)
from api.endpoints.auth import require_auth

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/settings", tags=["settings"])


# ============================================
# Pydantic Models for Request/Response
# ============================================

class AccountSettingsUpdate(BaseModel):
    display_name: Optional[str] = Field(None, max_length=100)
    avatar_url: Optional[str] = None
    timezone: Optional[str] = Field(None, max_length=50)
    language: Optional[str] = Field(None, max_length=10)


class AccountSettingsResponse(BaseModel):
    display_name: Optional[str]
    avatar_url: Optional[str]
    timezone: str
    language: str


class AppearanceSettingsUpdate(BaseModel):
    theme_mode: Optional[str] = Field(None, pattern="^(dark|light|system)$")
    accent_color: Optional[str] = Field(None, max_length=20)
    density: Optional[str] = Field(None, pattern="^(cozy|comfortable|compact)$")
    reduce_motion: Optional[bool] = None
    high_contrast: Optional[bool] = None


class AppearanceSettingsResponse(BaseModel):
    theme_mode: str
    accent_color: str
    density: str
    reduce_motion: bool
    high_contrast: bool


class NotificationSettingsUpdate(BaseModel):
    email_enabled: Optional[bool] = None
    in_app_enabled: Optional[bool] = None
    backup_failures: Optional[bool] = None
    backup_success: Optional[bool] = None
    low_storage: Optional[bool] = None
    security_alerts: Optional[bool] = None
    system_updates: Optional[bool] = None
    quiet_hours_start: Optional[str] = Field(None, pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
    quiet_hours_end: Optional[str] = Field(None, pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
    digest_frequency: Optional[str] = Field(None, pattern="^(daily|weekly|monthly|never)$")
    digest_time: Optional[str] = Field(None, pattern="^([01]?[0-9]|2[0-3]):[0-5][0-9]$")


class NotificationSettingsResponse(BaseModel):
    email_enabled: bool
    in_app_enabled: bool
    backup_failures: bool
    backup_success: bool
    low_storage: bool
    security_alerts: bool
    system_updates: bool
    quiet_hours_start: Optional[str]
    quiet_hours_end: Optional[str]
    digest_frequency: str
    digest_time: str


class PrivacySettingsUpdate(BaseModel):
    analytics_opt_in: Optional[bool] = None
    personalization_opt_in: Optional[bool] = None
    data_retention_days: Optional[int] = Field(None, ge=30, le=3650)


class PrivacySettingsResponse(BaseModel):
    analytics_opt_in: bool
    personalization_opt_in: bool
    data_retention_days: int


class AdvancedSettingsUpdate(BaseModel):
    debug_mode: Optional[bool] = None
    logging_level: Optional[str] = Field(None, pattern="^(normal|verbose|debug)$")
    experimental_features: Optional[Dict[str, bool]] = None


class AdvancedSettingsResponse(BaseModel):
    debug_mode: bool
    logging_level: str
    experimental_features: Dict[str, bool]


class AllSettingsResponse(BaseModel):
    user_id: int
    account: AccountSettingsResponse
    appearance: AppearanceSettingsResponse
    notifications: NotificationSettingsResponse
    privacy: PrivacySettingsResponse
    advanced: AdvancedSettingsResponse
    updated_at: Optional[str]


# ============================================
# Helper Functions
# ============================================

def get_user_id_from_token(token_name: str) -> int:
    """
    Extract user ID from token name.
    For now, we assume user_id=1 for the admin user.
    In a multi-user system, this would look up the user from the token.
    """
    # TODO: Implement proper user lookup when multi-user support is added
    return 1


def get_settings_mgr() -> SettingsManager:
    """Get the settings manager instance"""
    return get_settings_manager()


# ============================================
# Endpoints
# ============================================

@router.get("", response_model=AllSettingsResponse)
async def get_all_settings(token_name: str = Depends(require_auth("read"))):
    """Get all settings for the current user"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        settings = settings_mgr.get_settings(user_id)
        return settings_mgr.to_dict(settings)
    except Exception as e:
        logger.error(f"Failed to get settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve settings")


@router.get("/account", response_model=AccountSettingsResponse)
async def get_account_settings(token_name: str = Depends(require_auth("read"))):
    """Get account settings for the current user"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        settings = settings_mgr.get_settings(user_id)
        return {
            "display_name": settings.account.display_name,
            "avatar_url": settings.account.avatar_url,
            "timezone": settings.account.timezone,
            "language": settings.account.language
        }
    except Exception as e:
        logger.error(f"Failed to get account settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve account settings")


@router.put("/account", response_model=AccountSettingsResponse)
async def update_account_settings(
    updates: AccountSettingsUpdate,
    token_name: str = Depends(require_auth("write"))
):
    """Update account settings"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        update_dict = updates.dict(exclude_unset=True)
        if not update_dict:
            settings = settings_mgr.get_settings(user_id)
            return {
                "display_name": settings.account.display_name,
                "avatar_url": settings.account.avatar_url,
                "timezone": settings.account.timezone,
                "language": settings.account.language
            }

        account = settings_mgr.update_account(user_id, update_dict)
        return {
            "display_name": account.display_name,
            "avatar_url": account.avatar_url,
            "timezone": account.timezone,
            "language": account.language
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Failed to update account settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to update account settings")


@router.get("/appearance", response_model=AppearanceSettingsResponse)
async def get_appearance_settings(token_name: str = Depends(require_auth("read"))):
    """Get appearance settings"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        settings = settings_mgr.get_settings(user_id)
        return {
            "theme_mode": settings.appearance.theme_mode,
            "accent_color": settings.appearance.accent_color,
            "density": settings.appearance.density,
            "reduce_motion": settings.appearance.reduce_motion,
            "high_contrast": settings.appearance.high_contrast
        }
    except Exception as e:
        logger.error(f"Failed to get appearance settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve appearance settings")


@router.put("/appearance", response_model=AppearanceSettingsResponse)
async def update_appearance_settings(
    updates: AppearanceSettingsUpdate,
    token_name: str = Depends(require_auth("write"))
):
    """Update appearance settings"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        update_dict = updates.dict(exclude_unset=True)
        if not update_dict:
            settings = settings_mgr.get_settings(user_id)
            return {
                "theme_mode": settings.appearance.theme_mode,
                "accent_color": settings.appearance.accent_color,
                "density": settings.appearance.density,
                "reduce_motion": settings.appearance.reduce_motion,
                "high_contrast": settings.appearance.high_contrast
            }

        appearance = settings_mgr.update_appearance(user_id, update_dict)
        return {
            "theme_mode": appearance.theme_mode,
            "accent_color": appearance.accent_color,
            "density": appearance.density,
            "reduce_motion": appearance.reduce_motion,
            "high_contrast": appearance.high_contrast
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Failed to update appearance settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to update appearance settings")


@router.get("/notifications", response_model=NotificationSettingsResponse)
async def get_notification_settings(token_name: str = Depends(require_auth("read"))):
    """Get notification settings"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        settings = settings_mgr.get_settings(user_id)
        n = settings.notifications
        return {
            "email_enabled": n.email_enabled,
            "in_app_enabled": n.in_app_enabled,
            "backup_failures": n.backup_failures,
            "backup_success": n.backup_success,
            "low_storage": n.low_storage,
            "security_alerts": n.security_alerts,
            "system_updates": n.system_updates,
            "quiet_hours_start": n.quiet_hours_start,
            "quiet_hours_end": n.quiet_hours_end,
            "digest_frequency": n.digest_frequency,
            "digest_time": n.digest_time
        }
    except Exception as e:
        logger.error(f"Failed to get notification settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve notification settings")


@router.put("/notifications", response_model=NotificationSettingsResponse)
@router.patch("/notifications", response_model=NotificationSettingsResponse)
async def update_notification_settings(
    updates: NotificationSettingsUpdate,
    token_name: str = Depends(require_auth("write"))
):
    """Update notification settings (supports both PUT and PATCH)"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        update_dict = updates.dict(exclude_unset=True)
        if not update_dict:
            settings = settings_mgr.get_settings(user_id)
            n = settings.notifications
            return {
                "email_enabled": n.email_enabled,
                "in_app_enabled": n.in_app_enabled,
                "backup_failures": n.backup_failures,
                "backup_success": n.backup_success,
                "low_storage": n.low_storage,
                "security_alerts": n.security_alerts,
                "system_updates": n.system_updates,
                "quiet_hours_start": n.quiet_hours_start,
                "quiet_hours_end": n.quiet_hours_end,
                "digest_frequency": n.digest_frequency,
                "digest_time": n.digest_time
            }

        n = settings_mgr.update_notifications(user_id, update_dict)
        return {
            "email_enabled": n.email_enabled,
            "in_app_enabled": n.in_app_enabled,
            "backup_failures": n.backup_failures,
            "backup_success": n.backup_success,
            "low_storage": n.low_storage,
            "security_alerts": n.security_alerts,
            "system_updates": n.system_updates,
            "quiet_hours_start": n.quiet_hours_start,
            "quiet_hours_end": n.quiet_hours_end,
            "digest_frequency": n.digest_frequency,
            "digest_time": n.digest_time
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Failed to update notification settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to update notification settings")


@router.get("/privacy", response_model=PrivacySettingsResponse)
async def get_privacy_settings(token_name: str = Depends(require_auth("read"))):
    """Get data & privacy settings"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        settings = settings_mgr.get_settings(user_id)
        return {
            "analytics_opt_in": settings.privacy.analytics_opt_in,
            "personalization_opt_in": settings.privacy.personalization_opt_in,
            "data_retention_days": settings.privacy.data_retention_days
        }
    except Exception as e:
        logger.error(f"Failed to get privacy settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve privacy settings")


@router.put("/privacy", response_model=PrivacySettingsResponse)
@router.patch("/privacy", response_model=PrivacySettingsResponse)
async def update_privacy_settings(
    updates: PrivacySettingsUpdate,
    token_name: str = Depends(require_auth("write"))
):
    """Update privacy settings"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        update_dict = updates.dict(exclude_unset=True)
        if not update_dict:
            settings = settings_mgr.get_settings(user_id)
            return {
                "analytics_opt_in": settings.privacy.analytics_opt_in,
                "personalization_opt_in": settings.privacy.personalization_opt_in,
                "data_retention_days": settings.privacy.data_retention_days
            }

        privacy = settings_mgr.update_privacy(user_id, update_dict)
        return {
            "analytics_opt_in": privacy.analytics_opt_in,
            "personalization_opt_in": privacy.personalization_opt_in,
            "data_retention_days": privacy.data_retention_days
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Failed to update privacy settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to update privacy settings")


@router.get("/advanced", response_model=AdvancedSettingsResponse)
async def get_advanced_settings(token_name: str = Depends(require_auth("read"))):
    """Get advanced settings"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        settings = settings_mgr.get_settings(user_id)
        return {
            "debug_mode": settings.advanced.debug_mode,
            "logging_level": settings.advanced.logging_level,
            "experimental_features": settings.advanced.experimental_features
        }
    except Exception as e:
        logger.error(f"Failed to get advanced settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve advanced settings")


@router.put("/advanced", response_model=AdvancedSettingsResponse)
@router.patch("/advanced", response_model=AdvancedSettingsResponse)
async def update_advanced_settings(
    updates: AdvancedSettingsUpdate,
    token_name: str = Depends(require_auth("write"))
):
    """Update advanced settings"""
    user_id = get_user_id_from_token(token_name)
    settings_mgr = get_settings_mgr()

    try:
        update_dict = updates.dict(exclude_unset=True)
        if not update_dict:
            settings = settings_mgr.get_settings(user_id)
            return {
                "debug_mode": settings.advanced.debug_mode,
                "logging_level": settings.advanced.logging_level,
                "experimental_features": settings.advanced.experimental_features
            }

        advanced = settings_mgr.update_advanced(user_id, update_dict)
        return {
            "debug_mode": advanced.debug_mode,
            "logging_level": advanced.logging_level,
            "experimental_features": advanced.experimental_features
        }
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Failed to update advanced settings: {e}")
        raise HTTPException(status_code=500, detail="Failed to update advanced settings")


# ============================================
# Security-specific endpoints (extend auth.py)
# ============================================

class SecuritySettingsResponse(BaseModel):
    has_password: bool = True
    mfa_enabled: bool = False
    mfa_methods: list = []
    biometrics_enabled: bool = False
    active_sessions: int = 1


@router.get("/security", response_model=SecuritySettingsResponse)
async def get_security_settings(token_name: str = Depends(require_auth("read"))):
    """Get security settings (password, MFA, biometrics status)"""
    # For now, return basic security info
    # TODO: Implement full MFA and biometrics tracking
    return {
        "has_password": True,
        "mfa_enabled": False,
        "mfa_methods": [],
        "biometrics_enabled": False,
        "active_sessions": 1
    }
