"""
Centralized logging configuration for ArchieOS
Provides structured, secure logging with proper rotation and filtering
"""
import logging
import logging.handlers
import os
import sys
from datetime import datetime
from pathlib import Path
from typing import Dict, Any
import json


class SecurityFilter(logging.Filter):
    """Filter to remove sensitive information from logs"""
    
    SENSITIVE_PATTERNS = [
        'password', 'token', 'secret', 'key', 'auth', 
        'credential', 'hash', 'bearer', 'session'
    ]
    
    def filter(self, record):
        """Filter out sensitive information"""
        message = str(record.getMessage()).lower()
        
        # Don't log sensitive parameter values
        for pattern in self.SENSITIVE_PATTERNS:
            if pattern in message:
                record.msg = "[FILTERED: Sensitive information]"
                record.args = ()
                break
        
        return True


class StructuredFormatter(logging.Formatter):
    """Structured JSON formatter for better log parsing"""
    
    def format(self, record):
        log_entry = {
            'timestamp': datetime.fromtimestamp(record.created).isoformat(),
            'level': record.levelname,
            'logger': record.name,
            'message': record.getMessage(),
            'module': record.module,
            'function': record.funcName,
            'line': record.lineno
        }
        
        # Add exception info if present
        if record.exc_info:
            log_entry['exception'] = self.formatException(record.exc_info)
        
        # Add extra fields if present
        if hasattr(record, 'extra_data'):
            log_entry['extra'] = record.extra_data
        
        return json.dumps(log_entry)


class ArchieLogger:
    """
    Centralized logging configuration for ArchieOS
    """
    
    def __init__(self):
        self.log_level = os.getenv('ARCHIE_LOG_LEVEL', 'INFO').upper()
        self.log_file = os.getenv('ARCHIE_LOG_FILE', 'logs/archie.log')
        self.log_rotation_size = int(os.getenv('ARCHIE_LOG_ROTATION_SIZE_MB', '50')) * 1024 * 1024
        self.log_retention_count = int(os.getenv('ARCHIE_LOG_RETENTION_DAYS', '30'))
        self.is_production = os.getenv('ARCHIE_ENV', 'development') == 'production'
        
        self.setup_logging()
    
    def setup_logging(self):
        """Configure logging for the entire application"""
        
        # Create logs directory
        log_path = Path(self.log_file)
        log_path.parent.mkdir(parents=True, exist_ok=True)
        
        # Configure root logger
        root_logger = logging.getLogger()
        root_logger.setLevel(getattr(logging, self.log_level))
        
        # Clear any existing handlers
        for handler in root_logger.handlers[:]:
            root_logger.removeHandler(handler)
        
        # Console handler with different formats for dev/prod
        console_handler = logging.StreamHandler(sys.stdout)
        if self.is_production:
            console_handler.setFormatter(StructuredFormatter())
        else:
            console_handler.setFormatter(logging.Formatter(
                '%(asctime)s - %(name)s - %(levelname)s - %(message)s'
            ))
        
        # File handler with rotation
        file_handler = logging.handlers.RotatingFileHandler(
            self.log_file,
            maxBytes=self.log_rotation_size,
            backupCount=self.log_retention_count
        )
        file_handler.setFormatter(StructuredFormatter())
        
        # Add security filter to both handlers
        security_filter = SecurityFilter()
        console_handler.addFilter(security_filter)
        file_handler.addFilter(security_filter)
        
        # Add handlers to root logger
        root_logger.addHandler(console_handler)
        root_logger.addHandler(file_handler)
        
        # Configure specific loggers
        self._configure_specific_loggers()
        
        # Log startup message
        logging.info(f"📝 ArchieOS: Logging initialized (level={self.log_level}, file={self.log_file})")
    
    def _configure_specific_loggers(self):
        """Configure logging levels for specific modules"""
        
        logger_configs = {
            'uvicorn': logging.WARNING,
            'uvicorn.access': logging.WARNING,
            'fastapi': logging.INFO,
            'archie_core': logging.INFO,
            'passlib': logging.WARNING,
            'sqlite3': logging.WARNING,
        }
        
        for logger_name, level in logger_configs.items():
            logger = logging.getLogger(logger_name)
            logger.setLevel(level)
    
    def get_security_logger(self):
        """Get a dedicated security events logger"""
        security_logger = logging.getLogger('archie.security')
        
        # Create separate security log file
        security_log_path = Path(self.log_file).parent / 'security.log'
        
        if not any(isinstance(h, logging.handlers.RotatingFileHandler) 
                  and h.baseFilename == str(security_log_path) 
                  for h in security_logger.handlers):
            
            security_handler = logging.handlers.RotatingFileHandler(
                security_log_path,
                maxBytes=self.log_rotation_size,
                backupCount=self.log_retention_count
            )
            security_handler.setFormatter(StructuredFormatter())
            security_logger.addHandler(security_handler)
        
        return security_logger
    
    def get_audit_logger(self):
        """Get a dedicated audit logger for compliance"""
        audit_logger = logging.getLogger('archie.audit')
        
        # Create separate audit log file
        audit_log_path = Path(self.log_file).parent / 'audit.log'
        
        if not any(isinstance(h, logging.handlers.RotatingFileHandler) 
                  and h.baseFilename == str(audit_log_path) 
                  for h in audit_logger.handlers):
            
            audit_handler = logging.handlers.RotatingFileHandler(
                audit_log_path,
                maxBytes=self.log_rotation_size,
                backupCount=self.log_retention_count * 2  # Keep audit logs longer
            )
            audit_handler.setFormatter(StructuredFormatter())
            audit_logger.addHandler(audit_handler)
        
        return audit_logger


# Global logging instance
_archie_logger = None


def setup_archie_logging():
    """Initialize ArchieOS logging system"""
    global _archie_logger
    if _archie_logger is None:
        _archie_logger = ArchieLogger()
    return _archie_logger


def get_security_logger():
    """Get the security events logger"""
    if _archie_logger is None:
        setup_archie_logging()
    return _archie_logger.get_security_logger()


def get_audit_logger():
    """Get the audit events logger"""
    if _archie_logger is None:
        setup_archie_logging()
    return _archie_logger.get_audit_logger()


def log_security_event(event_type: str, details: Dict[str, Any], level: str = 'WARNING'):
    """Log a security event with structured data"""
    security_logger = get_security_logger()
    
    log_data = {
        'event_type': event_type,
        'timestamp': datetime.now().isoformat(),
        'details': details
    }
    
    getattr(security_logger, level.lower())(
        f"Security Event: {event_type}",
        extra={'extra_data': log_data}
    )


def log_audit_event(action: str, user: str, resource: str, outcome: str, details: Dict[str, Any] = None):
    """Log an audit event for compliance"""
    audit_logger = get_audit_logger()
    
    audit_data = {
        'action': action,
        'user': user,
        'resource': resource,
        'outcome': outcome,
        'timestamp': datetime.now().isoformat(),
        'details': details or {}
    }
    
    audit_logger.info(
        f"Audit: {user} {action} {resource} - {outcome}",
        extra={'extra_data': audit_data}
    )