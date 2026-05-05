"""
Simple rate limiter for ArchieOS API endpoints
"""
import time
import logging
from typing import Dict, Tuple
from collections import defaultdict, deque

logger = logging.getLogger(__name__)


class RateLimiter:
    """
    Simple in-memory rate limiter with sliding window
    In production, use Redis or a proper distributed rate limiter
    """
    
    def __init__(self):
        # Store request timestamps for each client
        self._requests: Dict[str, deque] = defaultdict(deque)
        
        # Rate limiting rules (requests per window in seconds)
        self._rules = {
            'login': (30, 60),          # 30 attempts per minute (generous for personal use)
            'api_general': (300, 60),   # 300 requests per minute
            'memory_store': (100, 60),  # 100 memory stores per minute
            'search': (120, 60),        # 120 searches per minute
            'memory_sync': (40, 60)     # 40 sync batches per minute
        }
    
    def is_allowed(self, client_id: str, endpoint_type: str = 'api_general') -> Tuple[bool, int]:
        """
        Check if request is allowed for this client
        
        Returns:
            (allowed: bool, retry_after_seconds: int)
        """
        if endpoint_type not in self._rules:
            endpoint_type = 'api_general'
        
        max_requests, window_seconds = self._rules[endpoint_type]
        current_time = time.time()
        
        # Clean old requests outside the window
        client_requests = self._requests[client_id]
        while client_requests and client_requests[0] < current_time - window_seconds:
            client_requests.popleft()
        
        # Check if limit exceeded
        if len(client_requests) >= max_requests:
            # Calculate retry after time
            oldest_request = client_requests[0]
            retry_after = int(oldest_request + window_seconds - current_time) + 1
            
            logger.warning(f"Rate limit exceeded for {client_id} on {endpoint_type}")
            return False, retry_after
        
        # Add current request
        client_requests.append(current_time)
        return True, 0
    
    def get_remaining(self, client_id: str, endpoint_type: str = 'api_general') -> int:
        """Get remaining requests for this client"""
        if endpoint_type not in self._rules:
            endpoint_type = 'api_general'
        
        max_requests, window_seconds = self._rules[endpoint_type]
        current_time = time.time()
        
        # Clean old requests
        client_requests = self._requests[client_id]
        while client_requests and client_requests[0] < current_time - window_seconds:
            client_requests.popleft()
        
        return max(0, max_requests - len(client_requests))
    
    def reset_client(self, client_id: str):
        """Reset rate limit for a specific client"""
        if client_id in self._requests:
            del self._requests[client_id]
            logger.info(f"Rate limit reset for {client_id}")

    def reset_all(self):
        """Reset all rate limits (useful on server restart)"""
        self._requests.clear()
        logger.info("All rate limits reset")


# Global rate limiter instance
_rate_limiter = RateLimiter()

def get_rate_limiter() -> RateLimiter:
    """Get the global rate limiter instance"""
    return _rate_limiter
