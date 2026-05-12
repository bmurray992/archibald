"""
Authentication endpoints for ArchieOS
"""
import os
import secrets
import uuid
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, List

from fastapi import APIRouter, HTTPException, Depends, Request, Response
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.templating import Jinja2Templates
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, Field, validator
from pathlib import Path
from passlib.context import CryptContext
import jwt
from jwt.exceptions import InvalidTokenError

from archie_core.auth_manager import AuthManager
from archie_core.rate_limiter import get_rate_limiter
from archie_core.audit_dispatcher import log_audit_event

logger = logging.getLogger(__name__)

# Get template directory
TEMPLATE_DIR = Path(__file__).parent.parent.parent / "web" / "templates"
templates = Jinja2Templates(directory=str(TEMPLATE_DIR))

router = APIRouter(prefix="/auth", tags=["authentication"])


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=50)
    password: str = Field(..., min_length=1, max_length=128)
    rememberMe: bool = False
    csrf_token: Optional[str] = Field(None, description="CSRF protection token")


class LoginResponse(BaseModel):
    success: bool
    message: str
    token: Optional[str] = None
    redirect_url: Optional[str] = None


# Device authentication models
class DeviceRegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Device name (e.g., 'percy-mac')")
    public_key_pem: Optional[str] = Field(None, alias="public_key", description="PEM-encoded public key (optional)")
    capabilities: List[str] = Field(default_factory=list, description="Capabilities/scopes for the device")

    @validator("name", pre=True)
    def accept_device_name(cls, v, values, **kwargs):
        # Accept either name or device_name
        if v is None and "device_name" in values:
            return values["device_name"]
        return v

    @validator("capabilities", pre=True)
    def parse_capabilities(cls, v):
        # Accept list or JSON string/CSV string; default to empty list
        if v is None:
            return []
        if isinstance(v, list):
            return v
        if isinstance(v, str):
            v = v.strip()
            if v == "":
                return []
            try:
                import json as _json
                parsed = _json.loads(v)
                if isinstance(parsed, list):
                    return parsed
            except Exception:
                # Treat as CSV
                return [part.strip() for part in v.split(",") if part.strip()]
        return []

    class Config:
        allow_population_by_field_name = True
        allow_population_by_alias = True
        extra = "ignore"


class DeviceRegisterResponse(BaseModel):
    device_id: str
    jwt: str
    expires_at: datetime


class DeviceRenewResponse(BaseModel):
    jwt: str
    expires_at: datetime


# Pairing models
class StartPairingRequest(BaseModel):
    device_type: str = Field(default="assistant", description="Type of device: assistant, client, service")
    expected_name: Optional[str] = Field(None, description="Expected device name (e.g., 'Percy')")


class StartPairingResponse(BaseModel):
    pairing_id: str
    pairing_code: str
    expires_at: datetime
    pairing_url: str


class CompletePairingRequest(BaseModel):
    pairing_code: str = Field(..., description="The pairing code from Archie UI")
    device_name: str = Field(..., min_length=1, max_length=100, description="Device name")
    device_type: str = Field(default="assistant", description="Type of device")
    public_key: Optional[str] = Field(None, description="Optional public key")


class DeviceInfoResponse(BaseModel):
    device_id: str
    device_name: str
    device_type: str
    device_token: Optional[str] = None
    created_at: str
    last_seen: Optional[str] = None
    status: str
    permissions: List[str]
    ip_address: Optional[str] = None
    platform: Optional[str] = None


class PairingStatusResponse(BaseModel):
    status: str  # pending, completed, expired
    device: Optional[DeviceInfoResponse] = None


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class UserProfileResponse(BaseModel):
    username: str
    full_name: str
    permissions: List[str]


# Device JWT configuration
DEVICE_JWT_SECRET = os.getenv("ARCHIE_JWT_SECRET", secrets.token_urlsafe(32))
DEVICE_JWT_ALGORITHM = "HS256"
DEVICE_TOKEN_EXPIRE_HOURS = 24

# HTTP Bearer scheme for device auth
bearer_scheme = HTTPBearer(auto_error=False)


# Password hashing context using bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# User management - move to environment variables for production
def get_users_from_env():
    """Load users from environment variables for security"""
    admin_username = os.getenv("ARCHIE_ADMIN_USERNAME", "admin")
    user_username = os.getenv("ARCHIE_USER_USERNAME", "user")
    admin_hash = os.getenv("ARCHIE_ADMIN_PASSWORD_HASH")
    user_hash = os.getenv("ARCHIE_USER_PASSWORD_HASH")

    if not admin_hash:
        # Only for development - hash the default password
        admin_hash = pwd_context.hash("admin")
    if not user_hash:
        # Only for development - hash the default password
        user_hash = pwd_context.hash("user")

    return {
        admin_username: {
            "password_hash": admin_hash,
            "permissions": ["read", "write", "delete"],
            "full_name": "Archive Administrator"
        },
        user_username: {
            "password_hash": user_hash,
            "permissions": ["read", "write"],
            "full_name": "Archive User"
        }
    }

USERS = get_users_from_env()

# CSRF protection
CSRF_SECRET_KEY = os.getenv("ARCHIE_CSRF_SECRET", secrets.token_urlsafe(32))

def generate_csrf_token() -> str:
    """Generate a CSRF token for form protection"""
    return secrets.token_urlsafe(32)

def verify_csrf_token(token: str, stored_token: str) -> bool:
    """Verify CSRF token matches stored value"""
    return token and stored_token and secrets.compare_digest(token, stored_token)


def hash_password(password: str) -> str:
    """Hash a password using bcrypt with salt"""
    return pwd_context.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a password against its bcrypt hash"""
    return pwd_context.verify(password, password_hash)


def get_auth_manager() -> AuthManager:
    """Get auth manager instance from container"""
    from archie_core.dependency_container import get_container
    container = get_container()
    return container.get_auth_manager()


def get_db_connection():
    """Get database connection from container"""
    from archie_core.db import Database
    db = Database()
    db.initialize()
    return db.connection


def create_device_token(device_id: str) -> tuple:
    """Create a JWT token for a device"""
    expires_at = datetime.now(timezone.utc) + timedelta(hours=DEVICE_TOKEN_EXPIRE_HOURS)
    payload = {
        "sub": f"device:{device_id}",
        "device_id": device_id,
        "exp": expires_at,
        "type": "device",
        "iat": datetime.now(timezone.utc)
    }
    token = jwt.encode(payload, DEVICE_JWT_SECRET, algorithm=DEVICE_JWT_ALGORITHM)
    return token, expires_at


def verify_device_token(token: str) -> Optional[dict]:
    """Verify and decode a device JWT token"""
    try:
        payload = jwt.decode(token, DEVICE_JWT_SECRET, algorithms=[DEVICE_JWT_ALGORITHM])
        if payload.get("type") != "device":
            return None
        return payload
    except InvalidTokenError:
        return None


def generate_pairing_code() -> str:
    """Generate a human-readable pairing code like '8742-ABCD'"""
    import random
    import string
    numbers = ''.join(random.choices(string.digits, k=4))
    letters = ''.join(random.choices(string.ascii_uppercase, k=4))
    return f"{numbers}-{letters}"


def ensure_pairing_sessions_table():
    """Create the pairing_sessions table if it doesn't exist"""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS pairing_sessions (
            id TEXT PRIMARY KEY,
            pairing_code TEXT UNIQUE NOT NULL,
            device_type TEXT NOT NULL DEFAULT 'assistant',
            expected_name TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            expires_at DATETIME NOT NULL,
            completed_at DATETIME,
            device_id TEXT,
            is_used BOOLEAN DEFAULT FALSE,
            FOREIGN KEY (device_id) REFERENCES devices(id)
        )
    """)
    conn.commit()


def get_device_from_db(device_id: str) -> Optional[dict]:
    """Get device info from database"""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, name, permissions, is_active FROM devices WHERE id = ?",
        (device_id,)
    )
    row = cursor.fetchone()
    if row:
        return {
            "id": row[0],
            "name": row[1],
            "permissions": row[2].split(",") if row[2] else ["read", "write"],
            "is_active": row[3]
        }
    return None


async def get_current_device(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)
) -> dict:
    """Dependency to get current authenticated device from JWT"""
    if not credentials:
        raise HTTPException(status_code=401, detail="Device authentication required")

    payload = verify_device_token(credentials.credentials)
    if not payload:
        raise HTTPException(status_code=401, detail="Invalid or expired device token")

    device_id = payload.get("device_id")
    device = get_device_from_db(device_id)

    if not device or not device.get("is_active"):
        raise HTTPException(status_code=401, detail="Device not found or inactive")

    # Update last_seen_at
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE devices SET last_seen_at = ? WHERE id = ?",
            (datetime.now(timezone.utc).isoformat(), device_id)
        )
        conn.commit()
    except Exception:
        pass  # Non-critical, don't fail the request

    return device


def require_device_auth():
    """Dependency to require device authentication"""
    return Depends(get_current_device)


@router.get("/csrf-token")
async def get_csrf_token(response: Response):
    """Get CSRF token for forms"""
    csrf_token = generate_csrf_token()
    # Store token in secure cookie for verification
    response.set_cookie(
        key="csrf_token",
        value=csrf_token,
        httponly=True,
        secure=os.getenv("ARCHIE_ENV", "development") == "production",
        samesite="strict",
        max_age=3600  # 1 hour
    )
    return {"csrf_token": csrf_token}

@router.get("/login")
async def login_page(request: Request):
    """Redirect to the new React login page"""
    from fastapi.responses import RedirectResponse
    return RedirectResponse(url="/archivist/login", status_code=302)


@router.post("/login")
async def login(login_data: LoginRequest, request: Request, response: Response):
    """Authenticate user and return session token"""
    
    try:
        # CSRF protection
        csrf_token_cookie = request.cookies.get("csrf_token")
        if not login_data.csrf_token or not verify_csrf_token(login_data.csrf_token, csrf_token_cookie):
            raise HTTPException(status_code=403, detail="Invalid CSRF token")
        
        # Rate limiting check
        client_ip = request.client.host if request.client else "unknown"
        rate_limiter = get_rate_limiter()
        allowed, retry_after = rate_limiter.is_allowed(client_ip, 'login')
        
        if not allowed:
            raise HTTPException(
                status_code=429, 
                detail=f"Too many login attempts. Try again in {retry_after} seconds",
                headers={"Retry-After": str(retry_after)}
            )
        # Get client info for audit logging
        user_agent = request.headers.get("user-agent", "Unknown")

        # Check if user exists
        user_info = USERS.get(login_data.username)
        if not user_info:
            # Log failed login attempt
            log_audit_event(
                event_type="login_failure",
                ip_address=client_ip,
                user_agent=user_agent,
                details=f"Invalid username: {login_data.username}"
            )
            raise HTTPException(status_code=401, detail="Invalid username or password")

        # Verify password
        if not verify_password(login_data.password, user_info["password_hash"]):
            # Log failed login attempt
            log_audit_event(
                event_type="login_failure",
                ip_address=client_ip,
                user_agent=user_agent,
                details=f"Invalid password for user: {login_data.username}"
            )
            raise HTTPException(status_code=401, detail="Invalid username or password")
        
        # Create authentication token using AuthManager
        auth_manager = get_auth_manager()
        
        # Generate session token for this user
        session_token = auth_manager.create_token(
            name=f"{login_data.username}_session_{datetime.now().strftime('%Y%m%d_%H%M%S')}",
            permissions=user_info["permissions"],
            description=f"Web session for {user_info['full_name']}"
        )
        
        # Set session duration
        expires_delta = timedelta(days=30 if login_data.rememberMe else 1)
        expires = datetime.now(timezone.utc) + expires_delta
        
        # Set secure HTTP-only cookie with proper security settings
        is_production = os.getenv("ARCHIE_ENV", "development") == "production"
        response.set_cookie(
            key="archie_session",
            value=f"Bearer {session_token}",
            expires=expires,
            httponly=True,
            secure=is_production,  # Enable in production with HTTPS
            samesite="strict",  # Stronger CSRF protection
            path="/",
            domain=None
        )

        # Log successful login
        log_audit_event(
            event_type="login_success",
            ip_address=client_ip,
            user_agent=user_agent,
            user_id=1,  # Default admin user
            details=f"Successful login for user: {login_data.username}"
        )

        return LoginResponse(
            success=True,
            message="Login successful",
            token=f"Bearer {session_token}",
            redirect_url="/web/archivist"
        )
        
    except HTTPException:
        raise
    except Exception as e:
        import logging
        logger = logging.getLogger(__name__)
        logger.error(f"Login error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Login failed")


@router.post("/logout")
async def logout(response: Response):
    """Logout user and clear session"""
    
    # Clear the session cookie
    response.delete_cookie(key="archie_session")
    
    return {
        "success": True,
        "message": "Logged out successfully",
        "redirect_url": "/archivist/login"
    }


@router.get("/check")
async def check_auth(request: Request):
    """Check if user is authenticated"""
    
    # Get token from cookie
    token = request.cookies.get("archie_session")
    if not token:
        return {"authenticated": False, "redirect": "/archivist/login"}
    
    # Remove hardcoded test tokens - security vulnerability
    # Test tokens should only be used in actual test environments
    
    # Verify token with AuthManager
    try:
        auth_manager = get_auth_manager()
        token_name = auth_manager.verify_token(token, "read")
        
        if token_name:
            return {
                "authenticated": True,
                "token_name": token_name,
                "permissions": auth_manager.list_tokens().get(token_name, {}).get("permissions", [])
            }
        else:
            return {"authenticated": False, "redirect": "/archivist/login"}
    except Exception as e:
        import logging
        logger = logging.getLogger(__name__)
        logger.error(f"Auth check error: {e}", exc_info=True)
        return {"authenticated": False, "redirect": "/archivist/login"}


# Removed insecure test login endpoint - use proper authentication only


def require_auth(required_permission: str = "read"):
    """Dependency to require authentication for protected routes"""
    
    def auth_dependency(request: Request) -> str:
        # Get token from cookie or header
        token = request.cookies.get("archie_session")
        if not token:
            # Try Authorization header as fallback
            auth_header = request.headers.get("Authorization")
            if auth_header and auth_header.startswith("Bearer "):
                token = auth_header
        
        if not token:
            raise HTTPException(status_code=401, detail="Authentication required")
        
        # Removed hardcoded test token - security vulnerability
        
        # Verify token with AuthManager
        try:
            auth_manager = get_auth_manager()
            token_name = auth_manager.verify_token(token, required_permission)
            
            if not token_name:
                raise HTTPException(status_code=401, detail="Invalid or expired token")
            
            return token_name
        except Exception as e:
            import logging
            logger = logging.getLogger(__name__)
            logger.error(f"Auth verification error: {e}", exc_info=True)
            raise HTTPException(status_code=401, detail="Authentication verification failed")

    return auth_dependency


# ============================================
# Device Authentication Endpoints (for Percy)
# ============================================

@router.post("/register_device", response_model=DeviceRegisterResponse)
async def register_device(payload: DeviceRegisterRequest):
    """
    Register a new device (e.g., Percy) and return a JWT token.
    This endpoint allows Percy to register itself for memory sync.
    """
    try:
        device_id = uuid.uuid4().hex
        now = datetime.now(timezone.utc).isoformat()

        logger.info(f"📱 Registering device: name={payload.name}, has_key={payload.public_key_pem is not None}")

        # Insert device into database
        conn = get_db_connection()
        cursor = conn.cursor()

        # Create devices table if it doesn't exist (include both public_key and public_key_pem)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS devices (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                public_key TEXT NOT NULL,
                public_key_pem TEXT,
                permissions TEXT NOT NULL DEFAULT 'read,write',
                capabilities TEXT NOT NULL DEFAULT '[]',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                is_active BOOLEAN DEFAULT TRUE,
                metadata JSON
            )
        """)
        conn.commit()  # Commit table creation separately

        # Check if device with same name already exists
        cursor.execute("SELECT id FROM devices WHERE name = ? AND is_active = TRUE", (payload.name,))
        existing = cursor.fetchone()
        if existing:
            # Return existing device info with a new token
            existing_id = existing[0]
            token, expires_at = create_device_token(existing_id)
            logger.info(f"🔄 Device already registered, returning existing: {payload.name} ({existing_id})")
            return DeviceRegisterResponse(
                device_id=existing_id,
                jwt=token,
                expires_at=expires_at
            )

        public_key_value = payload.public_key_pem or payload.name  # fallback to avoid NOT NULL failures
        capabilities_json = None
        try:
            import json as _json
            capabilities_json = _json.dumps(payload.capabilities or [])
        except Exception:
            capabilities_json = "[]"
        cursor.execute(
            """INSERT INTO devices (id, name, public_key, public_key_pem, permissions, capabilities, created_at, last_seen_at, is_active)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (device_id, payload.name, public_key_value, payload.public_key_pem, "read,write", capabilities_json, now, now, True)
        )
        conn.commit()

        # Create JWT token
        token, expires_at = create_device_token(device_id)

        logger.info(f"✅ Device registered: {payload.name} ({device_id})")

        # Log device registration
        log_audit_event(
            event_type="device_registered",
            ip_address="system",
            device_id=device_id,
            details=f"New device registered: {payload.name}"
        )

        return DeviceRegisterResponse(
            device_id=device_id,
            jwt=token,
            expires_at=expires_at
        )

    except Exception as e:
        logger.error(f"Device registration error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to register device: {str(e)}")


@router.post("/renew_device", response_model=DeviceRenewResponse)
async def renew_device_token(device: dict = Depends(get_current_device)):
    """
    Renew the JWT token for an authenticated device.
    Requires a valid device JWT in Authorization header.
    """
    try:
        token, expires_at = create_device_token(device["id"])
        logger.info(f"🔄 Token renewed for device: {device['name']}")
        return DeviceRenewResponse(jwt=token, expires_at=expires_at)
    except Exception as e:
        logger.error(f"Token renewal error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to renew token")


@router.get("/devices")
async def list_devices(
    type: Optional[str] = None,
    token_name: str = Depends(require_auth("read"))
):
    """List all registered devices (admin only)"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Check if devices table exists
        cursor.execute("""
            SELECT name FROM sqlite_master
            WHERE type='table' AND name='devices'
        """)
        if not cursor.fetchone():
            # Table doesn't exist yet - return empty list
            return {"devices": []}

        # Check what columns exist
        cursor.execute("PRAGMA table_info(devices)")
        columns = [col[1] for col in cursor.fetchall()]

        # Build query based on available columns
        select_cols = ["id", "name", "permissions", "created_at", "last_seen_at", "is_active"]
        if "device_type" in columns:
            select_cols.append("device_type")
        if "ip_address" in columns:
            select_cols.append("ip_address")
        if "platform" in columns:
            select_cols.append("platform")

        query = f"SELECT {', '.join(select_cols)} FROM devices"
        params = []

        if type:
            if "device_type" in columns:
                query += " WHERE device_type = ?"
                params.append(type)

        cursor.execute(query, params)
        rows = cursor.fetchall()

        devices = []
        for row in rows:
            device = {
                "device_id": row[0],
                "device_name": row[1],
                "permissions": row[2].split(",") if row[2] else [],
                "created_at": row[3],
                "last_seen": row[4],
                "status": "active" if bool(row[5]) else "inactive"
            }

            # Add optional fields if available
            col_idx = 6
            if "device_type" in columns:
                device["device_type"] = row[col_idx] or "assistant"
                col_idx += 1
            else:
                device["device_type"] = "assistant"

            if "ip_address" in columns and col_idx < len(row):
                device["ip_address"] = row[col_idx]
                col_idx += 1

            if "platform" in columns and col_idx < len(row):
                device["platform"] = row[col_idx]

            devices.append(device)

        return {"devices": devices}
    except Exception as e:
        logger.error(f"List devices error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to list devices")


@router.delete("/devices/{device_id}")
async def revoke_device(device_id: str, request: Request, token_name: str = Depends(require_auth("delete"))):
    """Revoke/deactivate a device"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Get device name before revoking
        cursor.execute("SELECT name FROM devices WHERE id = ?", (device_id,))
        device_row = cursor.fetchone()
        device_name = device_row[0] if device_row else "unknown"

        cursor.execute("UPDATE devices SET is_active = FALSE WHERE id = ?", (device_id,))
        conn.commit()

        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Device not found")

        logger.info(f"🚫 Device revoked: {device_id}")

        # Log device revocation
        client_ip = request.client.host if request.client else "unknown"
        log_audit_event(
            event_type="device_revoked",
            ip_address=client_ip,
            device_id=device_id,
            details=f"Device revoked: {device_name}",
            user_id=1
        )

        return {"success": True, "message": "Device revoked"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Revoke device error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to revoke device")


# ============================================
# Account Settings Endpoints
# ============================================

@router.get("/profile", response_model=UserProfileResponse)
async def get_profile(request: Request, token_name: str = Depends(require_auth("read"))):
    """Get current user's profile information"""
    # Extract username from token_name (format: username_session_timestamp)
    username = token_name.split("_session_")[0] if "_session_" in token_name else "admin"
    user_info = USERS.get(username, USERS.get("admin"))

    return UserProfileResponse(
        username=username,
        full_name=user_info.get("full_name", "Unknown"),
        permissions=user_info.get("permissions", ["read"])
    )


@router.post("/change-password")
async def change_password(
    request: Request,
    payload: ChangePasswordRequest,
    token_name: str = Depends(require_auth("write"))
):
    """Change current user's password"""
    # Extract username from token_name
    username = token_name.split("_session_")[0] if "_session_" in token_name else "admin"
    user_info = USERS.get(username)

    if not user_info:
        raise HTTPException(status_code=404, detail="User not found")

    # Verify current password
    if not verify_password(payload.current_password, user_info["password_hash"]):
        raise HTTPException(status_code=401, detail="Current password is incorrect")

    # Validate new password strength
    if len(payload.new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters")

    # Hash and update password
    new_hash = hash_password(payload.new_password)
    USERS[username]["password_hash"] = new_hash

    logger.info(f"🔐 Password changed for user: {username}")

    return {
        "success": True,
        "message": "Password changed successfully"
    }


@router.get("/account", response_class=HTMLResponse)
async def account_page(request: Request, response: Response):
    """Display the account settings page"""
    # Check if user is authenticated
    token = request.cookies.get("archie_session")
    if not token:
        return RedirectResponse(url="/archivist/login", status_code=302)

    csrf_token = generate_csrf_token()
    response.set_cookie(
        key="csrf_token",
        value=csrf_token,
        httponly=True,
        secure=os.getenv("ARCHIE_ENV", "development") == "production",
        samesite="strict",
        max_age=3600
    )

    return templates.TemplateResponse("account.html", {
        "request": request,
        "csrf_token": csrf_token
    })


# ============================================
# Device Pairing Endpoints (Quick Pair Flow)
# ============================================

@router.post("/devices/pair/start", response_model=StartPairingResponse)
async def start_pairing(
    request: Request,
    payload: StartPairingRequest,
    token_name: str = Depends(require_auth("write"))
):
    """
    Start a new pairing session. Returns a pairing code that can be entered on Percy.
    Only authenticated web users can start pairing.
    """
    try:
        ensure_pairing_sessions_table()

        pairing_id = uuid.uuid4().hex
        pairing_code = generate_pairing_code()
        now = datetime.now(timezone.utc)
        expires_at = now + timedelta(minutes=10)  # Code valid for 10 minutes

        # Get base URL from request
        base_url = str(request.base_url).rstrip('/')
        pairing_url = f"{base_url}/auth/devices/pair/{pairing_code}"

        conn = get_db_connection()
        cursor = conn.cursor()

        # Clean up expired sessions
        cursor.execute(
            "DELETE FROM pairing_sessions WHERE expires_at < ? AND is_used = FALSE",
            (now.isoformat(),)
        )

        # Insert new pairing session
        cursor.execute(
            """INSERT INTO pairing_sessions (id, pairing_code, device_type, expected_name, created_at, expires_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (pairing_id, pairing_code, payload.device_type, payload.expected_name, now.isoformat(), expires_at.isoformat())
        )
        conn.commit()

        logger.info(f"🔗 Pairing session started: {pairing_code} (expires {expires_at})")

        return StartPairingResponse(
            pairing_id=pairing_id,
            pairing_code=pairing_code,
            expires_at=expires_at,
            pairing_url=pairing_url
        )

    except Exception as e:
        logger.error(f"Start pairing error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to start pairing: {str(e)}")


@router.post("/devices/pair/complete", response_model=DeviceInfoResponse)
async def complete_pairing(request: Request, payload: CompletePairingRequest):
    """
    Complete a pairing session using the pairing code.
    Called by Percy to finish the pairing process.
    Returns device credentials including JWT token.
    """
    try:
        ensure_pairing_sessions_table()

        conn = get_db_connection()
        cursor = conn.cursor()

        # Find the pairing session
        cursor.execute(
            """SELECT id, device_type, expected_name, expires_at, is_used
               FROM pairing_sessions WHERE pairing_code = ?""",
            (payload.pairing_code,)
        )
        session = cursor.fetchone()

        if not session:
            raise HTTPException(status_code=404, detail="Invalid pairing code")

        pairing_id, device_type, expected_name, expires_at_str, is_used = session

        if is_used:
            raise HTTPException(status_code=400, detail="Pairing code already used")

        expires_at = datetime.fromisoformat(expires_at_str.replace('Z', '+00:00'))
        if datetime.now(timezone.utc) > expires_at:
            raise HTTPException(status_code=400, detail="Pairing code expired")

        # Create the device
        device_id = uuid.uuid4().hex
        now = datetime.now(timezone.utc).isoformat()

        # Get client IP
        client_ip = request.client.host if request.client else None

        # Ensure devices table exists
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS devices (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                public_key TEXT NOT NULL,
                public_key_pem TEXT,
                device_type TEXT DEFAULT 'assistant',
                permissions TEXT NOT NULL DEFAULT 'read,write',
                capabilities TEXT NOT NULL DEFAULT '[]',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                is_active BOOLEAN DEFAULT TRUE,
                ip_address TEXT,
                platform TEXT,
                metadata JSON
            )
        """)

        # Add device_type column if it doesn't exist (for existing tables)
        try:
            cursor.execute("ALTER TABLE devices ADD COLUMN device_type TEXT DEFAULT 'assistant'")
        except Exception:
            pass  # Column already exists

        try:
            cursor.execute("ALTER TABLE devices ADD COLUMN ip_address TEXT")
        except Exception:
            pass

        try:
            cursor.execute("ALTER TABLE devices ADD COLUMN platform TEXT")
        except Exception:
            pass

        permissions = "memory:read,memory:write,storage:read,storage:write"

        cursor.execute(
            """INSERT INTO devices (id, name, public_key, device_type, permissions, created_at, last_seen_at, is_active, ip_address)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (device_id, payload.device_name, payload.public_key or payload.device_name,
             payload.device_type, permissions, now, now, True, client_ip)
        )

        # Mark pairing session as used
        cursor.execute(
            "UPDATE pairing_sessions SET is_used = TRUE, completed_at = ?, device_id = ? WHERE id = ?",
            (now, device_id, pairing_id)
        )
        conn.commit()

        # Create JWT token for the device
        token, expires_at = create_device_token(device_id)

        logger.info(f"✅ Pairing completed: {payload.device_name} ({device_id})")

        # Log device pairing completion
        user_agent = request.headers.get("user-agent", "Unknown")
        log_audit_event(
            event_type="device_paired",
            ip_address=client_ip or "unknown",
            user_agent=user_agent,
            device_id=device_id,
            details=f"Device paired: {payload.device_name} (type: {payload.device_type})"
        )

        return DeviceInfoResponse(
            device_id=device_id,
            device_name=payload.device_name,
            device_type=payload.device_type,
            device_token=token,
            created_at=now,
            last_seen=now,
            status="active",
            permissions=permissions.split(","),
            ip_address=client_ip
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Complete pairing error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to complete pairing: {str(e)}")


@router.get("/devices/pair/{pairing_id}/status", response_model=PairingStatusResponse)
async def check_pairing_status(pairing_id: str, token_name: str = Depends(require_auth("read"))):
    """
    Check the status of a pairing session.
    Used by the UI to poll for completion.
    """
    try:
        ensure_pairing_sessions_table()

        conn = get_db_connection()
        cursor = conn.cursor()

        # Find by pairing_id or pairing_code
        cursor.execute(
            """SELECT id, pairing_code, expires_at, is_used, device_id, completed_at
               FROM pairing_sessions WHERE id = ? OR pairing_code = ?""",
            (pairing_id, pairing_id)
        )
        session = cursor.fetchone()

        if not session:
            return PairingStatusResponse(status="expired", device=None)

        session_id, pairing_code, expires_at_str, is_used, device_id, completed_at = session

        expires_at = datetime.fromisoformat(expires_at_str.replace('Z', '+00:00'))

        if is_used and device_id:
            # Pairing completed - get device info
            cursor.execute(
                """SELECT id, name, device_type, permissions, created_at, last_seen_at, is_active, ip_address, platform
                   FROM devices WHERE id = ?""",
                (device_id,)
            )
            device_row = cursor.fetchone()

            if device_row:
                device = DeviceInfoResponse(
                    device_id=device_row[0],
                    device_name=device_row[1],
                    device_type=device_row[2] or "assistant",
                    created_at=device_row[4] or "",
                    last_seen=device_row[5],
                    status="active" if device_row[6] else "inactive",
                    permissions=device_row[3].split(",") if device_row[3] else [],
                    ip_address=device_row[7],
                    platform=device_row[8]
                )
                return PairingStatusResponse(status="completed", device=device)

        if datetime.now(timezone.utc) > expires_at:
            return PairingStatusResponse(status="expired", device=None)

        return PairingStatusResponse(status="pending", device=None)

    except Exception as e:
        logger.error(f"Check pairing status error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to check pairing status")


@router.post("/devices/register", response_model=DeviceInfoResponse)
async def register_device_manual(
    request: Request,
    payload: CompletePairingRequest,
    token_name: str = Depends(require_auth("write"))
):
    """
    Manually register a device without pairing flow.
    Admin-only endpoint for generating device tokens directly.
    """
    try:
        device_id = uuid.uuid4().hex
        now = datetime.now(timezone.utc).isoformat()
        client_ip = request.client.host if request.client else None

        conn = get_db_connection()
        cursor = conn.cursor()

        # Ensure devices table exists with all columns
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS devices (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                public_key TEXT NOT NULL,
                public_key_pem TEXT,
                device_type TEXT DEFAULT 'assistant',
                permissions TEXT NOT NULL DEFAULT 'read,write',
                capabilities TEXT NOT NULL DEFAULT '[]',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                is_active BOOLEAN DEFAULT TRUE,
                ip_address TEXT,
                platform TEXT,
                metadata JSON
            )
        """)

        permissions = "memory:read,memory:write,storage:read,storage:write"

        cursor.execute(
            """INSERT INTO devices (id, name, public_key, device_type, permissions, created_at, last_seen_at, is_active, ip_address)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (device_id, payload.device_name, payload.public_key or payload.device_name,
             payload.device_type, permissions, now, now, True, client_ip)
        )
        conn.commit()

        # Create JWT token
        token, expires_at = create_device_token(device_id)

        logger.info(f"✅ Device manually registered: {payload.device_name} ({device_id})")

        return DeviceInfoResponse(
            device_id=device_id,
            device_name=payload.device_name,
            device_type=payload.device_type,
            device_token=token,
            created_at=now,
            last_seen=now,
            status="active",
            permissions=permissions.split(","),
            ip_address=client_ip
        )

    except Exception as e:
        logger.error(f"Manual device registration error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Failed to register device: {str(e)}")


@router.post("/devices/{device_id}/block")
async def block_device(device_id: str, request: Request, token_name: str = Depends(require_auth("delete"))):
    """Block a device, preventing it from accessing Archie"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Check if device exists
        cursor.execute("SELECT name FROM devices WHERE id = ?", (device_id,))
        device = cursor.fetchone()

        if not device:
            raise HTTPException(status_code=404, detail="Device not found")

        cursor.execute(
            "UPDATE devices SET is_active = FALSE WHERE id = ?",
            (device_id,)
        )
        conn.commit()

        logger.info(f"🚫 Device blocked: {device[0]} ({device_id})")

        # Log device blocking
        client_ip = request.client.host if request.client else "unknown"
        log_audit_event(
            event_type="device_blocked",
            ip_address=client_ip,
            device_id=device_id,
            details=f"Device blocked: {device[0]}",
            user_id=1
        )

        return {"success": True, "message": f"Device {device[0]} blocked"}

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Block device error: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail="Failed to block device")
