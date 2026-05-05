"""
Security Center endpoints for ArchieOS
Provides security monitoring, device management, lockdown controls, and audit log access
"""
import logging
from datetime import datetime
from typing import Optional, List
from dataclasses import asdict

from fastapi import APIRouter, HTTPException, Depends, Request, Response
from pydantic import BaseModel, Field

from archie_core.security_manager import (
    get_security_manager,
    SecurityManager,
    SecurityOverview,
    EventFilters,
    PaginatedEvents,
    AuditEventRecord,
    DeviceSecurityInfo,
    SessionInfo,
    LockdownStatus,
    BlockedIP,
    SecurityRule
)
from api.endpoints.auth import require_auth

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/security", tags=["security"])


# ============================================
# Pydantic Models for Request/Response
# ============================================

class SecurityOverviewResponse(BaseModel):
    last_login: Optional[dict] = None
    failed_attempts_24h: int = 0
    suspicious_events_7d: int = 0
    active_sessions: int = 0
    registered_devices: int = 0
    blocked_ips_count: int = 0
    lockdown_enabled: bool = False
    current_state: str = "secure"
    unread_notifications: int = 0


class AuditEventResponse(BaseModel):
    id: int
    event_type: str
    ip_address: str
    timestamp: str
    severity: str = "info"
    suspicious: bool = False
    rules_triggered: List[str] = []
    user_agent: Optional[str] = None
    user_id: Optional[int] = None
    session_id: Optional[str] = None
    device_id: Optional[str] = None
    details: Optional[str] = None
    geo_country: Optional[str] = None
    geo_city: Optional[str] = None


class PaginatedEventsResponse(BaseModel):
    events: List[AuditEventResponse]
    total: int
    page: int
    limit: int
    has_more: bool


class DeviceSecurityResponse(BaseModel):
    id: str
    name: str
    trust_level: str
    last_seen_at: Optional[str] = None
    last_known_ip: Optional[str] = None
    last_known_geo: Optional[str] = None
    failed_auth_attempts: int = 0
    is_active: bool = True
    created_at: Optional[str] = None


class SessionResponse(BaseModel):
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


class LockdownStatusResponse(BaseModel):
    enabled: bool = False
    whitelist_ips: List[str] = []
    whitelist_devices: List[str] = []
    enabled_at: Optional[str] = None
    enabled_by: Optional[str] = None
    duration_minutes: Optional[int] = None
    expires_at: Optional[str] = None
    reason: Optional[str] = None


class BlockedIPResponse(BaseModel):
    ip_address: str
    reason: Optional[str] = None
    blocked_at: Optional[str] = None
    blocked_by: Optional[str] = None
    expires_at: Optional[str] = None
    is_active: bool = True


class SecurityRuleResponse(BaseModel):
    id: str
    name: str
    rule_type: str
    description: Optional[str] = None
    threshold_value: Optional[int] = None
    threshold_window: Optional[int] = None
    enabled: bool = True
    severity: str = "warning"
    action: str = "flag"


# Request models
class UpdateDeviceTrustRequest(BaseModel):
    trust_level: str = Field(..., pattern="^(new|trusted|suspicious|blocked)$")


class UpdateRuleRequest(BaseModel):
    enabled: Optional[bool] = None
    threshold_value: Optional[int] = Field(None, ge=1, le=100)
    threshold_window: Optional[int] = Field(None, ge=60, le=86400)  # 1 min to 24 hours


class EnableLockdownRequest(BaseModel):
    whitelist_ips: List[str] = []
    whitelist_devices: List[str] = []
    reason: str = Field(..., min_length=1, max_length=500)
    duration_minutes: Optional[int] = Field(None, ge=1, le=10080)  # Max 7 days


class BlockIPRequest(BaseModel):
    ip_address: str = Field(..., min_length=7, max_length=45)
    reason: str = Field(..., min_length=1, max_length=500)
    expires_hours: Optional[int] = Field(None, ge=1, le=8760)  # Max 1 year


class UnblockIPRequest(BaseModel):
    ip_address: str = Field(..., min_length=7, max_length=45)


class MarkEventReviewedRequest(BaseModel):
    event_id: int


# ============================================
# Helper Functions
# ============================================

def get_security_mgr() -> SecurityManager:
    """Get the security manager instance"""
    return get_security_manager()


def get_client_ip(request: Request) -> str:
    """Extract client IP from request"""
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def get_session_id(request: Request) -> Optional[str]:
    """Extract session ID from request cookies"""
    return request.cookies.get("session_id")


# ============================================
# Overview Endpoints
# ============================================

@router.get("/overview", response_model=SecurityOverviewResponse)
async def get_security_overview(token_name: str = Depends(require_auth("read"))):
    """Get security dashboard overview stats"""
    security_mgr = get_security_mgr()

    try:
        overview = security_mgr.get_security_overview()
        return asdict(overview)
    except Exception as e:
        logger.error(f"Failed to get security overview: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve security overview")


# ============================================
# Audit Event Endpoints
# ============================================

@router.get("/events", response_model=PaginatedEventsResponse)
async def get_audit_events(
    page: int = 1,
    limit: int = 50,
    event_type: Optional[str] = None,
    severity: Optional[str] = None,
    suspicious: Optional[bool] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    ip_address: Optional[str] = None,
    device_id: Optional[str] = None,
    token_name: str = Depends(require_auth("read"))
):
    """Get paginated audit events with optional filters"""
    security_mgr = get_security_mgr()

    # Build filters
    filters = EventFilters(
        event_types=[event_type] if event_type else None,
        severity=severity,
        suspicious_only=suspicious or False,
        date_from=datetime.fromisoformat(date_from) if date_from else None,
        date_to=datetime.fromisoformat(date_to) if date_to else None,
        ip_address=ip_address,
        device_id=device_id
    )

    try:
        result = security_mgr.get_audit_events(filters=filters, page=page, limit=limit)
        return {
            "events": [asdict(e) for e in result.events],
            "total": result.total,
            "page": result.page,
            "limit": result.limit,
            "has_more": result.has_more
        }
    except Exception as e:
        logger.error(f"Failed to get audit events: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve audit events")


@router.get("/suspicious", response_model=List[AuditEventResponse])
async def get_suspicious_events(
    limit: int = 50,
    token_name: str = Depends(require_auth("read"))
):
    """Get recent suspicious events"""
    security_mgr = get_security_mgr()

    try:
        events = security_mgr.get_suspicious_events(limit=limit)
        return [asdict(e) for e in events]
    except Exception as e:
        logger.error(f"Failed to get suspicious events: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve suspicious events")


@router.post("/events/{event_id}/review")
async def mark_event_reviewed(
    event_id: int,
    token_name: str = Depends(require_auth("write"))
):
    """Mark a suspicious event as reviewed"""
    security_mgr = get_security_mgr()

    try:
        success = security_mgr.mark_event_reviewed(event_id)
        if success:
            return {"success": True, "message": "Event marked as reviewed"}
        raise HTTPException(status_code=404, detail="Event not found")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to mark event reviewed: {e}")
        raise HTTPException(status_code=500, detail="Failed to mark event as reviewed")


# ============================================
# Device Endpoints
# ============================================

@router.get("/devices", response_model=List[DeviceSecurityResponse])
async def get_devices(token_name: str = Depends(require_auth("read"))):
    """Get all devices with security information"""
    security_mgr = get_security_mgr()

    try:
        devices = security_mgr.get_devices_with_security_info()
        return [asdict(d) for d in devices]
    except Exception as e:
        logger.error(f"Failed to get devices: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve devices")


@router.post("/devices/{device_id}/trust")
async def update_device_trust(
    device_id: str,
    request_body: UpdateDeviceTrustRequest,
    token_name: str = Depends(require_auth("write"))
):
    """Update device trust level"""
    security_mgr = get_security_mgr()

    try:
        success = security_mgr.update_device_trust_level(device_id, request_body.trust_level)
        if success:
            return {"success": True, "message": f"Device trust level updated to {request_body.trust_level}"}
        raise HTTPException(status_code=404, detail="Device not found")
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to update device trust: {e}")
        raise HTTPException(status_code=500, detail="Failed to update device trust level")


# ============================================
# Session Endpoints
# ============================================

@router.get("/sessions", response_model=List[SessionResponse])
async def get_sessions(
    request: Request,
    token_name: str = Depends(require_auth("read"))
):
    """Get all active sessions"""
    security_mgr = get_security_mgr()
    current_session = get_session_id(request)

    try:
        sessions = security_mgr.get_active_sessions(current_session_id=current_session)
        return [asdict(s) for s in sessions]
    except Exception as e:
        logger.error(f"Failed to get sessions: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve sessions")


@router.post("/sessions/{session_id}/revoke")
async def revoke_session(
    session_id: str,
    request: Request,
    token_name: str = Depends(require_auth("write"))
):
    """Revoke a specific session"""
    security_mgr = get_security_mgr()
    current_session = get_session_id(request)

    # Prevent revoking current session
    if session_id == current_session:
        raise HTTPException(status_code=400, detail="Cannot revoke your current session")

    try:
        success = security_mgr.revoke_session(session_id)
        if success:
            return {"success": True, "message": "Session revoked"}
        raise HTTPException(status_code=404, detail="Session not found")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to revoke session: {e}")
        raise HTTPException(status_code=500, detail="Failed to revoke session")


@router.post("/sessions/revoke-all")
async def revoke_all_sessions(
    request: Request,
    token_name: str = Depends(require_auth("write"))
):
    """Revoke all sessions except current"""
    security_mgr = get_security_mgr()
    current_session = get_session_id(request)

    if not current_session:
        raise HTTPException(status_code=400, detail="Could not identify current session")

    try:
        count = security_mgr.revoke_all_sessions_except(current_session)
        return {"success": True, "message": f"Revoked {count} session(s)", "revoked_count": count}
    except Exception as e:
        logger.error(f"Failed to revoke sessions: {e}")
        raise HTTPException(status_code=500, detail="Failed to revoke sessions")


# ============================================
# Security Rules Endpoints
# ============================================

@router.get("/rules", response_model=List[SecurityRuleResponse])
async def get_security_rules(token_name: str = Depends(require_auth("read"))):
    """Get all security rules with their configuration"""
    security_mgr = get_security_mgr()

    try:
        rules = security_mgr.get_security_rules()
        return [asdict(r) for r in rules]
    except Exception as e:
        logger.error(f"Failed to get security rules: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve security rules")


@router.patch("/rules/{rule_id}")
async def update_security_rule(
    rule_id: str,
    request_body: UpdateRuleRequest,
    token_name: str = Depends(require_auth("write"))
):
    """Update security rule settings"""
    security_mgr = get_security_mgr()

    try:
        success = security_mgr.update_rule(
            rule_id=rule_id,
            enabled=request_body.enabled,
            threshold_value=request_body.threshold_value,
            threshold_window=request_body.threshold_window
        )
        if success:
            return {"success": True, "message": f"Rule {rule_id} updated"}
        raise HTTPException(status_code=404, detail="Rule not found")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to update rule: {e}")
        raise HTTPException(status_code=500, detail="Failed to update security rule")


# ============================================
# Lockdown Endpoints
# ============================================

@router.get("/lockdown", response_model=LockdownStatusResponse)
async def get_lockdown_status(token_name: str = Depends(require_auth("read"))):
    """Get current lockdown status"""
    security_mgr = get_security_mgr()

    try:
        status = security_mgr.get_lockdown_status()
        return asdict(status)
    except Exception as e:
        logger.error(f"Failed to get lockdown status: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve lockdown status")


@router.post("/lockdown/enable")
async def enable_lockdown(
    request_body: EnableLockdownRequest,
    request: Request,
    token_name: str = Depends(require_auth("write"))
):
    """Enable soft lockdown mode"""
    security_mgr = get_security_mgr()
    client_ip = get_client_ip(request)

    # Auto-whitelist current IP if not in list
    whitelist_ips = request_body.whitelist_ips.copy()
    if client_ip not in whitelist_ips and client_ip != "unknown":
        whitelist_ips.append(client_ip)

    try:
        success = security_mgr.enable_lockdown(
            whitelist_ips=whitelist_ips,
            whitelist_devices=request_body.whitelist_devices,
            reason=request_body.reason,
            duration_minutes=request_body.duration_minutes,
            enabled_by="admin"
        )
        if success:
            return {
                "success": True,
                "message": "Lockdown enabled",
                "whitelist_ips": whitelist_ips,
                "duration_minutes": request_body.duration_minutes
            }
        raise HTTPException(status_code=500, detail="Failed to enable lockdown")
    except Exception as e:
        logger.error(f"Failed to enable lockdown: {e}")
        raise HTTPException(status_code=500, detail="Failed to enable lockdown")


@router.post("/lockdown/disable")
async def disable_lockdown(token_name: str = Depends(require_auth("write"))):
    """Disable lockdown mode"""
    security_mgr = get_security_mgr()

    try:
        success = security_mgr.disable_lockdown()
        if success:
            return {"success": True, "message": "Lockdown disabled"}
        raise HTTPException(status_code=500, detail="Failed to disable lockdown")
    except Exception as e:
        logger.error(f"Failed to disable lockdown: {e}")
        raise HTTPException(status_code=500, detail="Failed to disable lockdown")


# ============================================
# IP Blocking Endpoints
# ============================================

@router.get("/blocked-ips", response_model=List[BlockedIPResponse])
async def get_blocked_ips(token_name: str = Depends(require_auth("read"))):
    """Get all blocked IPs"""
    security_mgr = get_security_mgr()

    try:
        blocked = security_mgr.get_blocked_ips()
        return [asdict(b) for b in blocked]
    except Exception as e:
        logger.error(f"Failed to get blocked IPs: {e}")
        raise HTTPException(status_code=500, detail="Failed to retrieve blocked IPs")


@router.post("/ip/block")
async def block_ip(
    request_body: BlockIPRequest,
    request: Request,
    token_name: str = Depends(require_auth("write"))
):
    """Block an IP address"""
    security_mgr = get_security_mgr()
    client_ip = get_client_ip(request)

    # Prevent blocking own IP
    if request_body.ip_address == client_ip:
        raise HTTPException(status_code=400, detail="Cannot block your own IP address")

    try:
        success = security_mgr.block_ip(
            ip_address=request_body.ip_address,
            reason=request_body.reason,
            blocked_by="admin",
            expires_hours=request_body.expires_hours
        )
        if success:
            return {"success": True, "message": f"IP {request_body.ip_address} blocked"}
        raise HTTPException(status_code=500, detail="Failed to block IP")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to block IP: {e}")
        raise HTTPException(status_code=500, detail="Failed to block IP")


@router.post("/ip/unblock")
async def unblock_ip(
    request_body: UnblockIPRequest,
    token_name: str = Depends(require_auth("write"))
):
    """Unblock an IP address"""
    security_mgr = get_security_mgr()

    try:
        success = security_mgr.unblock_ip(request_body.ip_address)
        if success:
            return {"success": True, "message": f"IP {request_body.ip_address} unblocked"}
        raise HTTPException(status_code=404, detail="IP not found in block list")
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to unblock IP: {e}")
        raise HTTPException(status_code=500, detail="Failed to unblock IP")


# ============================================
# Export Endpoint
# ============================================

@router.get("/export")
async def export_audit_log(
    format: str = "json",
    event_type: Optional[str] = None,
    severity: Optional[str] = None,
    suspicious: Optional[bool] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    token_name: str = Depends(require_auth("read"))
):
    """Export audit log as JSON or CSV"""
    if format not in ("json", "csv"):
        raise HTTPException(status_code=400, detail="Format must be 'json' or 'csv'")

    security_mgr = get_security_mgr()

    # Build filters
    filters = EventFilters(
        event_types=[event_type] if event_type else None,
        severity=severity,
        suspicious_only=suspicious or False,
        date_from=datetime.fromisoformat(date_from) if date_from else None,
        date_to=datetime.fromisoformat(date_to) if date_to else None
    )

    try:
        data = security_mgr.export_audit_log(format=format, filters=filters)

        # Set appropriate content type and filename
        if format == "csv":
            media_type = "text/csv"
            filename = f"archie_audit_log_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.csv"
        else:
            media_type = "application/json"
            filename = f"archie_audit_log_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.json"

        return Response(
            content=data,
            media_type=media_type,
            headers={"Content-Disposition": f"attachment; filename={filename}"}
        )
    except Exception as e:
        logger.error(f"Failed to export audit log: {e}")
        raise HTTPException(status_code=500, detail="Failed to export audit log")
