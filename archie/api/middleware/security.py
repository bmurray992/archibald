"""
Security middleware for ArchieOS API
"""
import os
from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Middleware to add security headers to all responses
    """
    
    def __init__(self, app):
        super().__init__(app)
        self.is_production = os.getenv("ARCHIE_ENV", "development") == "production"
    
    async def dispatch(self, request: Request, call_next) -> Response:
        response = await call_next(request)
        
        # Content Security Policy
        # Cloudflare-specific origins are allowlisted so the app can be fronted
        # by a Cloudflare Tunnel + Access: the Access auth handshake fetches
        # https://<team>.cloudflareaccess.com, and Cloudflare auto-injects
        # the Browser Insights beacon from static.cloudflareinsights.com.
        csp_policy = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; "
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
            "img-src 'self' data: blob:; "
            "font-src 'self' https://fonts.gstatic.com; "
            "connect-src 'self' https://*.cloudflareaccess.com https://static.cloudflareinsights.com; "
            "frame-ancestors 'none'; "
            "base-uri 'self';"
        )
        
        # Security headers
        security_headers = {
            # Prevent MIME type sniffing
            "X-Content-Type-Options": "nosniff",
            
            # Enable XSS filtering
            "X-XSS-Protection": "1; mode=block",
            
            # Prevent clickjacking
            "X-Frame-Options": "DENY",
            
            # Content Security Policy
            "Content-Security-Policy": csp_policy,
            
            # Referrer Policy
            "Referrer-Policy": "strict-origin-when-cross-origin",
            
            # Feature Policy / Permissions Policy
            "Permissions-Policy": (
                "geolocation=(), "
                "microphone=(), "
                "camera=(), "
                "payment=(), "
                "usb=(), "
                "magnetometer=(), "
                "accelerometer=(), "
                "gyroscope=()"
            ),
            
            # Remove server information
            "Server": "ArchieOS",
        }
        
        # HTTPS-only headers (only in production)
        if self.is_production:
            security_headers.update({
                # HTTP Strict Transport Security
                "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
                
                # Expect Certificate Transparency
                "Expect-CT": "max-age=86400, enforce"
            })
        
        # Add all security headers
        for header, value in security_headers.items():
            response.headers[header] = value
        
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """
    Rate limiting middleware using our custom rate limiter
    """
    
    def __init__(self, app):
        super().__init__(app)
        from archie_core.rate_limiter import get_rate_limiter
        self.rate_limiter = get_rate_limiter()
    
    async def dispatch(self, request: Request, call_next) -> Response:
        # Skip rate limiting for static files, health checks, favicon, archivist assets, and device registration
        if (
            request.url.path.startswith("/static")
            or request.url.path == "/health"
            or request.url.path.endswith("/favicon.ico")
            or request.url.path.startswith("/archivist")
            or request.url.path == "/"
            or request.url.path == "/auth/register_device"
            or request.url.path == "/auth/renew_device"
        ):
            return await call_next(request)
        
        # Get client identifier
        client_ip = request.client.host if request.client else "unknown"
        forwarded_for = request.headers.get("X-Forwarded-For")
        if forwarded_for:
            client_ip = forwarded_for.split(",")[0].strip()
        
        # Determine endpoint type for rate limiting
        endpoint_type = "api_general"
        path = request.url.path.lower()
        
        if "/memory/store" in path:
            endpoint_type = "memory_store"
        elif "/api/memory/sync" in path:
            endpoint_type = "memory_sync"
        elif "/memory/search" in path or "/search" in path:
            endpoint_type = "search"
        elif "/auth/login" in path:
            endpoint_type = "login"
        
        # Check rate limit
        allowed, retry_after = self.rate_limiter.is_allowed(client_ip, endpoint_type)
        
        if not allowed:
            from fastapi import HTTPException
            response = Response(
                content='{"detail": "Rate limit exceeded"}',
                status_code=429,
                media_type="application/json"
            )
            response.headers["Retry-After"] = str(retry_after)
            response.headers["X-RateLimit-Limit"] = "100"
            response.headers["X-RateLimit-Remaining"] = "0"
            response.headers["X-RateLimit-Reset"] = str(retry_after)
            return response
        
        # Add rate limit info to response
        response = await call_next(request)
        remaining = self.rate_limiter.get_remaining(client_ip, endpoint_type)
        
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        
        return response
