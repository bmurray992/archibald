"""
Dependency injection container for ArchieOS
Replaces global variables with proper singleton management
"""
import threading
from typing import Optional, Dict, Any
import logging

from archie_core.memory_manager import MemoryManager
from archie_core.storage_manager import ArchieStorageManager
from archie_core.personality import ArchiePersonality
from archie_core.auth_manager import AuthManager

logger = logging.getLogger(__name__)


class ServiceContainer:
    """
    Thread-safe dependency injection container for ArchieOS services
    """
    
    def __init__(self):
        self._lock = threading.RLock()
        self._instances: Dict[str, Any] = {}
        self._initialized = False
    
    def initialize(self):
        """Initialize all core services"""
        with self._lock:
            if self._initialized:
                return
            
            logger.info("🏗️ ArchieOS: Initializing service container...")
            
            # Initialize services in dependency order
            self._instances['memory_manager'] = MemoryManager()
            self._instances['storage_manager'] = ArchieStorageManager()
            self._instances['personality'] = ArchiePersonality()
            self._instances['auth_manager'] = AuthManager()
            
            self._initialized = True
            logger.info("✅ ArchieOS: Service container initialized successfully!")
    
    def get_memory_manager(self) -> MemoryManager:
        """Get memory manager instance"""
        with self._lock:
            if not self._initialized:
                raise RuntimeError("Service container not initialized")
            return self._instances['memory_manager']
    
    def get_storage_manager(self) -> ArchieStorageManager:
        """Get storage manager instance"""
        with self._lock:
            if not self._initialized:
                raise RuntimeError("Service container not initialized")
            return self._instances['storage_manager']
    
    def get_personality(self) -> ArchiePersonality:
        """Get personality instance"""
        with self._lock:
            if not self._initialized:
                raise RuntimeError("Service container not initialized")
            return self._instances['personality']
    
    def get_auth_manager(self) -> AuthManager:
        """Get auth manager instance"""
        with self._lock:
            if not self._initialized:
                raise RuntimeError("Service container not initialized")
            return self._instances['auth_manager']
    
    def is_initialized(self) -> bool:
        """Check if container is initialized"""
        with self._lock:
            return self._initialized
    
    def shutdown(self):
        """Gracefully shutdown all services"""
        with self._lock:
            if not self._initialized:
                return
            
            logger.info("🏁 ArchieOS: Shutting down service container...")
            
            # Shutdown services in reverse order
            for service_name, service in reversed(list(self._instances.items())):
                try:
                    if hasattr(service, 'close'):
                        service.close()
                    logger.info(f"✅ Shutdown {service_name}")
                except Exception as e:
                    logger.error(f"❌ Error shutting down {service_name}: {e}")
            
            self._instances.clear()
            self._initialized = False
            logger.info("🏁 ArchieOS: Service container shutdown complete")


# Global container instance (singleton)
_container: Optional[ServiceContainer] = None
_container_lock = threading.RLock()


def get_container() -> ServiceContainer:
    """Get the global service container instance"""
    global _container
    with _container_lock:
        if _container is None:
            _container = ServiceContainer()
        return _container


def init_services():
    """Initialize all services in the container"""
    container = get_container()
    container.initialize()


def shutdown_services():
    """Shutdown all services"""
    global _container
    with _container_lock:
        if _container:
            _container.shutdown()
            _container = None