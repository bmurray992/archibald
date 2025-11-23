"""
ArchieOS Typed Memory API - CRUD operations for unified entities
"""
import json
import logging
import time
import uuid
from datetime import datetime
from typing import Dict, Any, List, Optional
from fastapi import APIRouter, HTTPException, Depends, Query
from pydantic import ValidationError

from .db import Database
from .models import (
    EntityType, MemorySearchRequest, MemoryUpsertRequest,
    NoteSummary, Event, EmailThread, Task, Contact, Recipe, 
    Workout, HealthSummary, Transaction, MediaItem
)
from .events import emit_entity_event
from .auth import require_device_auth, get_device_auth_manager
import base64

logger = logging.getLogger(__name__)

# Entity type to model mapping
ENTITY_MODEL_MAP = {
    EntityType.NOTE: NoteSummary,
    EntityType.EVENT: Event,
    EntityType.EMAIL_THREAD: EmailThread,
    EntityType.TASK: Task,
    EntityType.CONTACT: Contact,
    EntityType.RECIPE: Recipe,
    EntityType.WORKOUT: Workout,
    EntityType.HEALTH_SUMMARY: HealthSummary,
    EntityType.TRANSACTION: Transaction,
    EntityType.MEDIA_ITEM: MediaItem
}

router = APIRouter(prefix="/api/memory", tags=["memory"])


class MemoryManager:
    """Manages typed entity operations"""
    
    def __init__(self):
        self.db = Database()
        self.db.initialize()
    
    async def upsert_entity(self, 
                           entity_type: EntityType, 
                           entity_data: Dict[str, Any],
                           tags: List[str] = None,
                           sensitive: bool = False,
                           device_id: Optional[str] = None,
                           plugin_name: Optional[str] = None,
                           domain: Optional[str] = None,
                           metadata: Optional[Dict[str, Any]] = None,
                           occurred_at: Optional[int] = None) -> str:
        """Create or update a typed entity with extended provenance fields"""
        
        # Validate entity data against its model
        model_class = ENTITY_MODEL_MAP.get(entity_type)
        if not model_class:
            raise ValueError(f"Unsupported entity type: {entity_type}")

        if metadata is not None and not isinstance(metadata, dict):
            raise ValueError("metadata must be a JSON object")
        
        try:
            # Validate the data
            validated_entity = model_class(**entity_data)
            entity_id = validated_entity.id
            
        except ValidationError as e:
            raise ValueError(f"Invalid {entity_type.value} data: {e}")
        
        # Check if entity exists
        existing_entity = self.db.get_entity(entity_id)
        action = "updated" if existing_entity else "created"
        
        # Prepare entity for storage
        # Normalize occurred_at (prefer explicit field, fallback to created)
        occurred_at_value = occurred_at or entity_data.get('occurred_at')
        if isinstance(occurred_at_value, datetime):
            occurred_at_value = int(occurred_at_value.timestamp())
        elif isinstance(occurred_at_value, (int, float)):
            occurred_at_value = int(occurred_at_value)
        else:
            created_value = entity_data.get('created')
            if isinstance(created_value, datetime):
                occurred_at_value = int(created_value.timestamp())
            elif isinstance(created_value, (int, float)):
                occurred_at_value = int(created_value)

        entity = {
            'id': entity_id,
            'type': entity_type.value,
            'payload': validated_entity.dict(),
            'tags': tags or [],
            'assistant_id': device_id or 'unknown',
            'plugin_name': plugin_name,
            'domain': domain,
            'metadata': metadata,
            'occurred_at': occurred_at_value,
            'sensitive': sensitive,
            'archived': False
        }
        
        if existing_entity:
            # Update existing
            self.db.update_entity(entity_id, {
                'payload': validated_entity.dict(),
                'tags': tags or existing_entity.get('tags', []),
                'plugin_name': plugin_name or existing_entity.get('plugin_name'),
                'domain': domain or existing_entity.get('domain'),
                'metadata': metadata if metadata is not None else existing_entity.get('metadata'),
                'occurred_at': occurred_at_value or existing_entity.get('occurred_at')
            })
        else:
            # Create new
            self.db.insert_entity(entity)
        
        # Emit event
        await emit_entity_event(action, entity_type.value, entity_id, {
            'sensitive': sensitive,
            'tags': tags or []
        })
        
        logger.info(f"📝 Entity {action}: {entity_type.value}/{entity_id}")
        return entity_id
    
    async def get_entity(self, entity_id: str) -> Optional[Dict[str, Any]]:
        """Get a single entity by ID"""
        entity = self.db.get_entity(entity_id)
        
        if entity:
            # Emit access event
            await emit_entity_event("accessed", entity['type'], entity_id, {})
            
        return entity
    
    async def search_entities(self, request: MemorySearchRequest) -> Dict[str, Any]:
        """Search entities with filters"""
        
        # Convert datetime to timestamps
        since_ts = int(request.since.timestamp()) if request.since else None
        until_ts = int(request.until.timestamp()) if request.until else None
        occurred_since_ts = int(request.occurred_since.timestamp()) if request.occurred_since else None
        occurred_until_ts = int(request.occurred_until.timestamp()) if request.occurred_until else None
        
        # Search database
        search_result = self.db.search_entities(
            query=request.query,
            entity_type=request.type.value if request.type else None,
            assistant_id=request.assistant_id or request.device_id,
            tags=request.tags,
            plugin_name=request.plugin_name,
            domain=request.domain,
            since=since_ts,
            until=until_ts,
            occurred_since=occurred_since_ts,
            occurred_until=occurred_until_ts,
            limit=request.limit,
            offset=request.offset,
            include_archived=request.include_archived
        )
        
        entities = getattr(search_result, "results", search_result)
        total_count = getattr(search_result, "total_count", len(entities))
        has_more = getattr(search_result, "has_more", len(entities) == request.limit)
        
        # Emit search event
        await emit_entity_event("searched", "multiple", "", {
            'query': request.query,
            'type_filter': request.type.value if request.type else None,
            'results_count': len(entities)
        })
        
        return {
            'entities': entities,
            'total_count': total_count,
            'offset': request.offset,
            'limit': request.limit,
            'has_more': has_more
        }
    
    async def delete_entity(self, entity_id: str) -> bool:
        """Delete an entity"""
        entity = self.db.get_entity(entity_id)
        if not entity:
            return False
        
        entity_type = entity['type']
        
        # Delete from database
        success = self.db.delete_entity(entity_id)
        
        if success:
            # Emit deletion event
            await emit_entity_event("deleted", entity_type, entity_id, {})
            logger.info(f"🗑️ Entity deleted: {entity_type}/{entity_id}")
        
        return success
    
    async def get_entity_stats(self) -> Dict[str, Any]:
        """Get entity statistics"""
        stats = self.db.get_stats()
        
        return {
            'total_entities': stats.get('total_entities', 0),
            'entities_by_type': stats.get('entities_by_type', {}),
            'total_links': stats.get('total_links', 0),
            'database_size_bytes': stats.get('database_size_bytes', 0),
            'supported_entity_types': [t.value for t in EntityType],
            'last_updated': datetime.now().isoformat()
        }
    
    def close(self):
        """Close database connection"""
        self.db.close()


# Global memory manager
_memory_manager: Optional[MemoryManager] = None


def get_memory_manager() -> MemoryManager:
    """Get or create memory manager instance"""
    global _memory_manager
    if _memory_manager is None:
        _memory_manager = MemoryManager()
    return _memory_manager


# API Routes

@router.get("/search")
async def search_memories(
    query: Optional[str] = Query(None, description="Search query"),
    type: Optional[EntityType] = Query(None, description="Entity type filter"),
    tags: Optional[str] = Query(None, description="Comma-separated tags"),
    since: Optional[datetime] = Query(None, description="Start date filter"),
    until: Optional[datetime] = Query(None, description="End date filter"),
    occurred_since: Optional[datetime] = Query(None, description="Occurred at start filter"),
    occurred_until: Optional[datetime] = Query(None, description="Occurred at end filter"),
    plugin_name: Optional[str] = Query(None, description="Plugin name filter"),
    domain: Optional[str] = Query(None, description="Domain filter"),
    assistant_id: Optional[str] = Query(None, description="Assistant/device filter"),
    limit: int = Query(50, ge=1, le=1000, description="Maximum results"),
    offset: int = Query(0, ge=0, description="Result offset"),
    include_archived: bool = Query(False, description="Include archived entities"),
    device_info: Dict[str, Any] = Depends(require_device_auth("memory.read"))
):
    """Search through stored memories"""
    
    # Parse tags
    tags_list = []
    if tags:
        tags_list = [tag.strip() for tag in tags.split(',') if tag.strip()]
    
    # Create search request
    search_request = MemorySearchRequest(
        query=query,
        type=type,
        tags=tags_list,
        since=since,
        until=until,
        occurred_since=occurred_since,
        occurred_until=occurred_until,
        plugin_name=plugin_name,
        domain=domain,
        assistant_id=assistant_id or device_info.get('device_id'),
        limit=limit,
        offset=offset,
        include_archived=include_archived
    )
    
    memory_manager = get_memory_manager()
    result = await memory_manager.search_entities(search_request)
    
    return {
        'success': True,
        'data': result,
        'message': f"Found {len(result['entities'])} entities"
    }


@router.post("/upsert")
async def upsert_entity(
    request: MemoryUpsertRequest,
    device_info: Dict[str, Any] = Depends(require_device_auth("memory.write"))
):
    """Create or update an entity"""
    
    try:
        memory_manager = get_memory_manager()
        
        entity_id = await memory_manager.upsert_entity(
            entity_type=request.type,
            entity_data=request.entity,
            tags=request.tags,
            sensitive=request.sensitive,
            device_id=request.assistant_id or device_info.get('device_id'),
            plugin_name=request.plugin_name,
            domain=request.domain,
            metadata=request.metadata,
            occurred_at=int(request.occurred_at.timestamp()) if request.occurred_at else None
        )
        
        return {
            'success': True,
            'data': {'entity_id': entity_id},
            'message': f"Entity {request.type.value} saved successfully"
        }
        
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"Failed to upsert entity: {e}")
        raise HTTPException(status_code=500, detail="Failed to save entity")


@router.get("/{entity_type}/{entity_id}")
async def get_entity(
    entity_type: EntityType,
    entity_id: str,
    device_info: Dict[str, Any] = Depends(require_device_auth("memory.read"))
):
    """Get a specific entity"""
    
    memory_manager = get_memory_manager()
    entity = await memory_manager.get_entity(entity_id)
    
    if not entity:
        raise HTTPException(status_code=404, detail="Entity not found")
    
    # Check entity type matches
    if entity['type'] != entity_type.value:
        raise HTTPException(status_code=400, detail="Entity type mismatch")
    
    return {
        'success': True,
        'data': entity,
        'message': "Entity retrieved successfully"
    }


@router.delete("/{entity_type}/{entity_id}")
async def delete_entity(
    entity_type: EntityType,
    entity_id: str,
    device_info: Dict[str, Any] = Depends(require_device_auth("memory.write"))
):
    """Delete an entity"""
    
    memory_manager = get_memory_manager()
    
    # Verify entity exists and type matches
    entity = await memory_manager.get_entity(entity_id)
    if not entity:
        raise HTTPException(status_code=404, detail="Entity not found")
    
    if entity['type'] != entity_type.value:
        raise HTTPException(status_code=400, detail="Entity type mismatch")
    
    # Delete entity
    success = await memory_manager.delete_entity(entity_id)
    
    if not success:
        raise HTTPException(status_code=500, detail="Failed to delete entity")
    
    return {
        'success': True,
        'message': f"Entity {entity_type.value}/{entity_id} deleted successfully"
    }


@router.get("/stats")
async def get_memory_stats(
    device_info: Dict[str, Any] = Depends(require_device_auth("memory.read"))
):
    """Get memory system statistics"""
    
    memory_manager = get_memory_manager()
    stats = await memory_manager.get_entity_stats()
    
    return {
        'success': True,
        'data': stats,
        'message': "Memory statistics retrieved"
    }


@router.post("/{entity_type}/{entity_id}/archive")
async def archive_entity(
    entity_type: EntityType,
    entity_id: str,
    device_info: Dict[str, Any] = Depends(require_device_auth("memory.write"))
):
    """Archive an entity"""
    
    memory_manager = get_memory_manager()
    
    # Get entity
    entity = await memory_manager.get_entity(entity_id)
    if not entity:
        raise HTTPException(status_code=404, detail="Entity not found")
    
    if entity['type'] != entity_type.value:
        raise HTTPException(status_code=400, detail="Entity type mismatch")
    
    # Update archived status
    success = memory_manager.db.update_entity(entity_id, {'archived': True})
    
    if success:
        await emit_entity_event("archived", entity_type.value, entity_id, {})
        return {
            'success': True,
            'message': f"Entity {entity_type.value}/{entity_id} archived"
        }
    else:
        raise HTTPException(status_code=500, detail="Failed to archive entity")


@router.post("/{entity_type}/{entity_id}/restore")
async def restore_entity(
    entity_type: EntityType,
    entity_id: str,
    device_info: Dict[str, Any] = Depends(require_device_auth("memory.write"))
):
    """Restore an archived entity"""
    
    memory_manager = get_memory_manager()
    
    # Get entity
    entity = await memory_manager.get_entity(entity_id)
    if not entity:
        raise HTTPException(status_code=404, detail="Entity not found")
    
    if entity['type'] != entity_type.value:
        raise HTTPException(status_code=400, detail="Entity type mismatch")
    
    # Update archived status
    success = memory_manager.db.update_entity(entity_id, {'archived': False})
    
    if success:
        await emit_entity_event("restored", entity_type.value, entity_id, {})
        return {
            'success': True,
            'message': f"Entity {entity_type.value}/{entity_id} restored"
        }
    else:
        raise HTTPException(status_code=500, detail="Failed to restore entity")


@router.post("/sync/from_percy")
async def sync_from_percy(
    payload: Dict[str, Any],
    device_info: Dict[str, Any] = Depends(require_device_auth("memory.sync"))
):
        """Receive a signed batch of memory entries from a registered device (Percy).

        Expected payload shape:
        {
          "batch_id": "...",
          "timestamp": "ISO timestamp",
          "entries": [ {"type": "note", "entity": {...}, "tags": [...], "sensitive": false, "metadata": {...} }, ... ],
          "signature": "BASE64_SIG"  # signature over the canonical JSON of {batch_id,timestamp,entries}
        }
        """

        # Basic validation
        if not payload or 'entries' not in payload:
            raise HTTPException(status_code=400, detail="Invalid payload: missing entries")

        signature_b64 = payload.get('signature')
        if not signature_b64:
            raise HTTPException(status_code=400, detail="Missing signature")

        # Recreate canonical message for signature verification (exclude signature field)
        signed_obj = {k: payload[k] for k in payload.keys() if k != 'signature'}
        canonical = json.dumps(signed_obj, sort_keys=True, separators=(',', ':')).encode('utf-8')

        # Decode signature
        try:
            sig_bytes = base64.b64decode(signature_b64)
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid base64 signature")

        # Verify signature using device's registered public key
        auth_manager = get_device_auth_manager()
        verified = auth_manager.verify_message_signature(device_info['device_id'], canonical, sig_bytes)
        if not verified:
            logger.warning(f"Signature verification failed for device {device_info.get('device_name')}")
            raise HTTPException(status_code=401, detail="Invalid signature")

        entries = payload.get('entries', [])
        if len(entries) > 500:
            raise HTTPException(status_code=413, detail="Batch too large (max 500 entries)")

        # Soft payload size limit (~2MB)
        try:
            payload_size = len(json.dumps(payload).encode("utf-8"))
            if payload_size > 2 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="Batch payload too large (>2MB)")
        except Exception:
            pass

        # Process entries
        memory_manager = get_memory_manager()
        stored_ids = []
        skipped = []

        for entry in entries:
            # Respect per-entry opt-outs
            metadata = entry.get('metadata') or {}
            if metadata.get('archive_opt_out'):
                skipped.append({'reason': 'archive_opt_out', 'entry': entry.get('entity', {}).get('id')})
                continue

            # Zone-based sensitivity handling
            zone = int(metadata.get('zone', 0)) if metadata.get('zone') is not None else 0
            sensitive = bool(entry.get('sensitive', False) or zone >= 2)

            # Insert / upsert the entity
            try:
                if not entry.get('type') or not entry.get('entity'):
                    raise ValueError("Missing required fields: type/entity")

                # Expect entry['type'] to be a valid EntityType value
                etype = EntityType(entry.get('type'))
                occurred_at = entry.get('occurred_at') or metadata.get('occurred_at')
                plugin_name = entry.get('plugin_name') or metadata.get('plugin')
                domain = entry.get('domain') or metadata.get('domain')

                entity_id = await memory_manager.upsert_entity(
                    entity_type=etype,
                    entity_data=entry.get('entity', {}),
                    tags=entry.get('tags', []),
                    sensitive=sensitive,
                    device_id=device_info.get('device_id'),
                    plugin_name=plugin_name,
                    domain=domain,
                    metadata=metadata,
                    occurred_at=occurred_at
                )

                stored_ids.append(entity_id)

            except Exception as e:
                logger.error(f"Failed to store entry from batch {payload.get('batch_id')}: {e}")
                skipped.append({'reason': str(e), 'entry': entry.get('entity', {}).get('id')})

        logger.info(f"Percy sync batch {payload.get('batch_id')} stored={len(stored_ids)} skipped={len(skipped)} device={device_info.get('device_id')}")

        return {
            'success': True,
            'data': {
                'batch_id': payload.get('batch_id'),
                'stored_ids': stored_ids,
                'skipped': skipped
            },
            'message': f"Processed batch with {len(stored_ids)} stored, {len(skipped)} skipped"
        }


def register_memory_routes(app):
    """Register memory API routes with FastAPI app"""
    app.include_router(router)
