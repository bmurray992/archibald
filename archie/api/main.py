"""
Archie's Main API Application - The gateway to memory archival services
"""
import logging
import os
from contextlib import asynccontextmanager
from datetime import datetime
from typing import List, Optional

from fastapi import FastAPI, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, FileResponse
from pydantic import BaseModel, Field
from pathlib import Path

from archie_core.dependency_container import get_container, init_services, shutdown_services
from archie_core.memory_api import register_memory_routes
from archie_core.auth import require_device_auth
from api.endpoints import storage, system, web, auth, backup, settings, security

# Get project paths
PROJECT_ROOT = Path(__file__).parent.parent
WEB_DIR = PROJECT_ROOT / "web"
STATIC_DIR = WEB_DIR / "static"
# Optional new React Archivist UI build output
ARCHIVIST_UI_DIST = PROJECT_ROOT / "archivist-ui" / "dist"

# Configure centralized logging
from archie_core.logging_config import setup_archie_logging, log_security_event, log_audit_event
setup_archie_logging()
logger = logging.getLogger(__name__)

# Service container for dependency injection
container = get_container()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan management with dependency injection"""

    # Startup
    logger.info("🧠 ArchieOS: Starting up the memory and storage systems...")
    try:
        # DB consolidation Phase 2: per-DB schema migrators run before service
        # init, then the verifier compares the live schema against the declared
        # contract. Migrators are no-ops in Phase 2 (empty migration dirs); they
        # exist so future schema changes ship as .sql files instead of inline
        # ALTERs. The verifier raises SchemaDriftError on any missing table or
        # column — boot fails, which is the desired failure mode.
        from archie_core.database_migrator import get_legacy_migrator, get_state_migrator
        from archie_core.schema_verifier import verify_all

        get_state_migrator().migrate()
        get_legacy_migrator().migrate()
        verify_all()

        init_services()
        logger.info("✅ ArchieOS: Ready to serve your memory and file storage needs!")
    except Exception as e:
        logger.error(f"❌ ArchieOS startup failed: {e}")
        raise

    yield

    # Shutdown
    logger.info("🏁 ArchieOS: Shutting down gracefully...")
    try:
        shutdown_services()
    except Exception as e:
        logger.error(f"Error during shutdown: {e}")


# FastAPI app instance
app = FastAPI(
    title="ArchieOS - Intelligent Storage Operating System",
    description="Long-term memory storage, file management, and intelligent archival services with personality",
    version="2.0.0",
    lifespan=lifespan
)

# Security middleware (add before other middleware)
from api.middleware.security import SecurityHeadersMiddleware, RateLimitMiddleware
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RateLimitMiddleware)

# CORS middleware for Percy integration (secure configuration)
allowed_origins = os.getenv("ARCHIE_CORS_ORIGINS", "http://localhost:3000,http://localhost:8080").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in allowed_origins],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],  # Explicit methods only
    allow_headers=["Authorization", "Content-Type", "X-CSRF-Token"],  # Explicit headers only
)

# Mount static files
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")

# Serve new React-based Archivist UI at /archivist if the build exists
if ARCHIVIST_UI_DIST.exists():
    archivist_index = ARCHIVIST_UI_DIST / "index.html"

    # Mount static assets (js, css, etc) at /archivist/assets
    assets_dir = ARCHIVIST_UI_DIST / "assets"
    if assets_dir.exists():
        app.mount(
            "/archivist/assets",
            StaticFiles(directory=str(assets_dir)),
            name="archivist-assets"
        )

    @app.get("/archivist", include_in_schema=False)
    async def serve_archivist_root():
        """Root SPA entrypoint."""
        if archivist_index.exists():
            return FileResponse(archivist_index)
        raise HTTPException(status_code=404, detail="Archie UI not built")

    @app.get("/archivist/{full_path:path}", include_in_schema=False)
    async def serve_archivist_spa(full_path: str):
        """SPA fallback for the new Archivist UI - serves index.html for all routes."""
        # Check if it's a static file request first
        static_file = ARCHIVIST_UI_DIST / full_path
        if static_file.exists() and static_file.is_file():
            return FileResponse(static_file)
        # Otherwise serve index.html for SPA routing
        if archivist_index.exists():
            return FileResponse(archivist_index)
        raise HTTPException(status_code=404, detail="Archie UI not built")

    @app.get("/web/archivist", include_in_schema=False)
    async def archivist_legacy_redirect():
        """Redirect legacy /web/archivist to new /archivist."""
        from fastapi.responses import RedirectResponse
        return RedirectResponse(url="/archivist", status_code=307)

# Include routers
app.include_router(auth.router)
app.include_router(settings.router)
app.include_router(storage.router)
app.include_router(system.router)
app.include_router(web.router)
app.include_router(backup.router)
app.include_router(security.router)
# Register memory API routes (typed entity CRUD + sync endpoints)
register_memory_routes(app)

# Root redirect to login page
@app.get("/")
async def root_redirect():
    """Redirect root to new React login page"""
    from fastapi.responses import RedirectResponse
    return RedirectResponse(url="/archivist/login", status_code=302)

# Legacy UI preserved at /archivist-legacy
@app.get("/archivist-legacy", response_class=HTMLResponse)
async def archivist_legacy_redirect():
    """Redirect to the legacy archivist interface"""
    from fastapi.responses import RedirectResponse
    return RedirectResponse(url="/web/archivist", status_code=302)


# Pydantic models
class MemoryEntry(BaseModel):
    content: str = Field(..., description="The memory content to store")
    entry_type: str = Field(..., description="Type of memory entry")
    assistant_id: str = Field(default="percy", description="ID of the assistant")
    plugin_source: Optional[str] = Field(None, description="Source plugin")
    metadata: Optional[dict] = Field(None, description="Additional metadata")
    tags: Optional[List[str]] = Field(None, description="Memory tags")
    confidence: float = Field(default=1.0, ge=0.0, le=1.0, description="Confidence score")
    source_method: str = Field(default="ui", description="How the memory was created")


class InteractionEntry(BaseModel):
    user_message: str = Field(..., description="User's message")
    assistant_response: str = Field(..., description="Assistant's response")
    assistant_id: str = Field(default="percy", description="Assistant ID")
    context: Optional[str] = Field(None, description="Additional context")
    session_id: Optional[str] = Field(None, description="Session identifier")
    plugin_used: Optional[str] = Field(None, description="Plugin that handled interaction")
    intent_detected: Optional[str] = Field(None, description="Detected user intent")


class SearchQuery(BaseModel):
    query: Optional[str] = Field(None, description="Text to search for")
    entry_type: Optional[str] = Field(None, description="Filter by entry type")
    assistant_id: Optional[str] = Field(None, description="Filter by assistant")
    tags: Optional[List[str]] = Field(None, description="Filter by tags")
    date_from: Optional[datetime] = Field(None, description="Start date filter")
    date_to: Optional[datetime] = Field(None, description="End date filter")
    limit: int = Field(default=50, ge=1, le=1000, description="Maximum results")
    archived: bool = Field(default=False, description="Include archived memories")


class ArchieResponse(BaseModel):
    """Standard Archie response format with personality"""
    success: bool
    message: str
    data: Optional[dict] = None
    archie_says: Optional[str] = None  # Archie's personality response


def get_memory_manager():
    """Dependency to get memory manager instance"""
    try:
        return container.get_memory_manager()
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


def get_personality():
    """Dependency to get personality instance"""
    try:
        return container.get_personality()
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


def get_storage_manager():
    """Dependency to get storage manager instance"""
    try:
        return container.get_storage_manager()
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


def get_auth_manager():
    """Dependency to get auth manager instance"""
    try:
        return container.get_auth_manager()
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))


# API Endpoints



@app.get("/health", response_model=ArchieResponse)
async def health_check(
    memory_mgr = Depends(get_memory_manager),
    personality = Depends(get_personality)
):
    """Health check endpoint with memory stats"""
    try:
        stats = memory_mgr.get_memory_stats()
        archie_comment = personality.format_response("stats_summary", stats)
        
        return ArchieResponse(
            success=True,
            message="All systems operational",
            data=stats,
            archie_says=archie_comment
        )
    except Exception as e:
        logger.error(f"Health check failed: {e}")
        return ArchieResponse(
            success=False,
            message="System check failed",
            archie_says=personality.format_response("error")
        )


@app.post("/memory/store", response_model=ArchieResponse)
async def store_memory(
    entry: MemoryEntry,
    device_info = Depends(require_device_auth("memory.write")),
    memory_mgr = Depends(get_memory_manager),
    personality = Depends(get_personality)
):
    """Store a new memory entry"""
    logger.warning("Deprecated endpoint /memory/store used; prefer /api/memory/upsert")
    try:
        memory_id = memory_mgr.store_memory(
            content=entry.content,
            entry_type=entry.entry_type,
            assistant_id=entry.assistant_id,
            plugin_source=entry.plugin_source,
            metadata=entry.metadata,
            tags=entry.tags,
            confidence=entry.confidence,
            source_method=entry.source_method
        )
        
        archie_comment = personality.format_response("memory_stored", entry.dict())
        archie_comment = personality.add_memory_context(archie_comment, entry.entry_type)
        
        return ArchieResponse(
            success=True,
            message=f"Memory stored with ID {memory_id}",
            data={"memory_id": memory_id},
            archie_says=archie_comment
        )
        
    except Exception as e:
        logger.error(f"Failed to store memory: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/memory/search", response_model=ArchieResponse)
async def search_memories(
    search: SearchQuery,
    device_info = Depends(require_device_auth("memory.read")),
    memory_mgr = Depends(get_memory_manager),
    personality = Depends(get_personality)
):
    """Search through stored memories"""
    logger.warning("Deprecated endpoint /memory/search used; prefer /api/memory/search")
    try:
        results = memory_mgr.search_memories(
            query=search.query,
            entry_type=search.entry_type,
            assistant_id=search.assistant_id,
            tags=search.tags,
            date_from=search.date_from,
            date_to=search.date_to,
            limit=search.limit,
            archived=search.archived
        )
        
        archie_comment = personality.format_response("search_results", results)
        
        return ArchieResponse(
            success=True,
            message=f"Found {len(results)} memories",
            data={"memories": results, "count": len(results)},
            archie_says=archie_comment
        )
        
    except Exception as e:
        logger.error(f"Memory search failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/interaction/store", response_model=ArchieResponse)
async def store_interaction(
    interaction: InteractionEntry,
    memory_mgr = Depends(get_memory_manager),
    personality = Depends(get_personality)
):
    """Store a conversation interaction"""
    try:
        interaction_id = memory_mgr.store_interaction(
            user_message=interaction.user_message,
            assistant_response=interaction.assistant_response,
            assistant_id=interaction.assistant_id,
            context=interaction.context,
            session_id=interaction.session_id,
            plugin_used=interaction.plugin_used,
            intent_detected=interaction.intent_detected
        )
        
        archie_comment = personality.add_memory_context(
            personality.format_response("memory_stored"),
            "interaction"
        )
        
        return ArchieResponse(
            success=True,
            message=f"Interaction stored with ID {interaction_id}",
            data={"interaction_id": interaction_id},
            archie_says=archie_comment
        )
        
    except Exception as e:
        logger.error(f"Failed to store interaction: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/stats", response_model=ArchieResponse)
async def get_statistics(
    memory_mgr = Depends(get_memory_manager),
    personality = Depends(get_personality)
):
    """Get detailed memory statistics"""
    try:
        stats = memory_mgr.get_memory_stats()
        archie_comment = personality.format_response("stats_summary", stats)
        
        return ArchieResponse(
            success=True,
            message="Memory statistics retrieved",
            data=stats,
            archie_says=archie_comment
        )
        
    except Exception as e:
        logger.error(f"Failed to get statistics: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/maintenance/archive", response_model=ArchieResponse)
async def archive_old_memories(
    days_old: int = Query(default=90, ge=1, description="Archive memories older than this many days"),
    memory_mgr = Depends(get_memory_manager),
    personality = Depends(get_personality)
):
    """Archive old memories"""
    try:
        archived_count = memory_mgr.archive_old_memories(days_old)
        
        if archived_count > 0:
            archie_comment = f"Splendid! I've archived {archived_count} old memories. The filing system is now even tidier!"
        else:
            archie_comment = "Nothing needed archiving - the memory vaults are already perfectly organized!"
        
        return ArchieResponse(
            success=True,
            message=f"Archived {archived_count} memories",
            data={"archived_count": archived_count, "days_threshold": days_old},
            archie_says=archie_comment
        )
        
    except Exception as e:
        logger.error(f"Failed to archive memories: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/archie/greeting", response_model=ArchieResponse)
async def get_archie_greeting(
    personality = Depends(get_personality)
):
    """Get a friendly greeting from Archie"""
    greeting = personality.format_response("greeting")
    return ArchieResponse(
        success=True,
        message="Archie says hello",
        archie_says=greeting
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8090, log_level="info")
