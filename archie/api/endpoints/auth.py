"""
Authentication endpoints for ArchieOS
"""
import os
import secrets
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, HTTPException, Depends, Request, Response
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel, Field
from pathlib import Path
from passlib.context import CryptContext

from archie_core.auth_manager import AuthManager
from archie_core.rate_limiter import get_rate_limiter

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


# Password hashing context using bcrypt
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# User management - move to environment variables for production
def get_users_from_env():
    """Load users from environment variables for security"""
    admin_hash = os.getenv("ARCHIE_ADMIN_PASSWORD_HASH")
    user_hash = os.getenv("ARCHIE_USER_PASSWORD_HASH")
    
    if not admin_hash:
        # Only for development - hash the default password
        admin_hash = pwd_context.hash("admin")
    if not user_hash:
        # Only for development - hash the default password  
        user_hash = pwd_context.hash("user")
    
    return {
        "admin": {
            "password_hash": admin_hash,
            "permissions": ["read", "write", "delete"],
            "full_name": "Archive Administrator"
        },
        "user": {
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

@router.get("/login", response_class=HTMLResponse)
async def login_page(request: Request, response: Response):
    """Display the login page"""
    csrf_token = generate_csrf_token()
    # Store CSRF token in secure cookie
    response.set_cookie(
        key="csrf_token",
        value=csrf_token,
        httponly=True,
        secure=os.getenv("ARCHIE_ENV", "development") == "production",
        samesite="strict",
        max_age=3600
    )
    return templates.TemplateResponse("login.html", {
        "request": request,
        "csrf_token": csrf_token
    })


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
        # Check if user exists
        user_info = USERS.get(login_data.username)
        if not user_info:
            raise HTTPException(status_code=401, detail="Invalid username or password")
        
        # Verify password
        if not verify_password(login_data.password, user_info["password_hash"]):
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
        expires = datetime.utcnow() + expires_delta
        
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
        "redirect_url": "/auth/login"
    }


@router.get("/check")
async def check_auth(request: Request):
    """Check if user is authenticated"""
    
    # Get token from cookie
    token = request.cookies.get("archie_session")
    if not token:
        return {"authenticated": False, "redirect": "/auth/login"}
    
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
            return {"authenticated": False, "redirect": "/auth/login"}
    except Exception as e:
        import logging
        logger = logging.getLogger(__name__)
        logger.error(f"Auth check error: {e}", exc_info=True)
        return {"authenticated": False, "redirect": "/auth/login"}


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