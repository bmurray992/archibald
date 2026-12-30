"""How Percy becomes a device, and keeps its token fresh."""
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from .auth import (
    JWT_EXP_DAYS,
    get_device_auth_manager,
    require_device_auth,
    require_pairing_key,
)

router = APIRouter(prefix="/auth", tags=["pairing"])

SCOPES = ["memory.read", "memory.write", "memory.search", "memory.sync"]


class PairRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    public_key: Optional[str] = None  # only for signed batches


class DeviceToken(BaseModel):
    device_id: str
    jwt: str
    expires_at: datetime


def issue_token(device_id: str) -> tuple:
    expires_at = datetime.now(timezone.utc) + timedelta(days=JWT_EXP_DAYS)
    return get_device_auth_manager().generate_device_token(device_id, SCOPES), expires_at


# async, because the database connection may only be used by the thread it was made in
@router.post(
    "/register_device",
    response_model=DeviceToken,
    dependencies=[Depends(require_pairing_key)],
)
async def register_device(request: PairRequest):
    db = get_device_auth_manager().db
    known = db.connection.execute(
        "SELECT id FROM devices WHERE name = ? AND is_active", (request.name,)
    ).fetchone()
    if known:
        device_id = known["id"]
        if request.public_key:
            db.connection.execute(
                "UPDATE devices SET public_key = ? WHERE id = ?", (request.public_key, device_id)
            )
    else:
        device_id = db.register_device(
            {
                "id": uuid.uuid4().hex,
                "name": request.name,
                "public_key": request.public_key or "",
                "capabilities": SCOPES,
            }
        )
    token, expires_at = issue_token(device_id)
    return DeviceToken(device_id=device_id, jwt=token, expires_at=expires_at)


@router.post("/renew_device", response_model=DeviceToken)
async def renew_device(device: Dict[str, Any] = Depends(require_device_auth())):
    token, expires_at = issue_token(device["device_id"])
    return DeviceToken(device_id=device["device_id"], jwt=token, expires_at=expires_at)
