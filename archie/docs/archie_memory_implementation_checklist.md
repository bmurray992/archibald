# Archie Memory Implementation Checklist

Each item: WHAT / WHERE / WHY / HOW.

- [x] Add plugin/domain/metadata fields to entities schema  
      WHERE: `archie_core/db.py` (`_create_schema`), migration script; `archie_core/models.py` (`Entity`, `MemoryUpsertRequest`).  
      WHY: Percy needs structured filters and provenance without overloading tags.  
      HOW: Add columns `plugin_name TEXT`, `domain TEXT`, `metadata TEXT`, `occurred_at INTEGER`; include in FTS text; default to NULL; add indexes on `plugin_name`, `domain`, `occurred_at`, `created`, `assistant_id`.

- [x] Persist new fields in typed upsert path  
      WHERE: `archie_core/memory_api.py::MemoryManager.upsert_entity`.  
      WHY: Ensure plugin/domain/metadata/occurred_at survive upsert and are queryable.  
      HOW: Accept extra keys from `entity_data`/request, merge into entity payload and DB columns; pass through tags; keep deterministic IDs.

- [x] Expand search filters for Percy  
      WHERE: `archie_core/memory_api.py::search_entities`; `Database.search_entities` in `archie_core/db.py`.  
      WHY: Percy queries by plugin/domain, time windows, device/assistant.  
      HOW: Add optional filters (`plugin_name`, `domain`, `assistant_id`, `occurred_since`, `occurred_until`); update SQL and response to return accurate `total_count` and `has_more`.

- [x] Harden `/api/memory/sync/from_percy` for canonical contract  
      WHERE: `archie_core/memory_api.py::sync_from_percy`.  
      WHY: Batch ingest is the primary Percy path; must honor new schema and limits.  
      HOW: Validate per-entry `occurred_at`, `plugin_name`/`domain`, `metadata`; enforce batch size/byte limits; map to new columns; set `sensitive` based on metadata/zone; return per-entry errors.

- [x] Deprecate or forward legacy `/memory/store` & `/memory/search`  
      WHERE: `api/main.py`.  
      WHY: Reduce duplication and align Percy traffic on typed API with auth.  
      HOW: Add `require_device_auth` to these routes or forward internally to `/api/memory/*`; mark deprecated in responses/logs; optionally feature-flag removal.

- [x] Device auth and scopes for Percy  
      WHERE: `archie_core/auth.py`.  
      WHY: Percy needs stable scopes and renewal flow.  
      HOW: Confirm/extend scopes list (e.g., `memor`y.search`or reuse`memory.read`); document register/renew usage; optionally add rate limit per device in `api/middleware/security.py`.

- [x] Observability and limits  
      WHERE: `api/middleware/security.py`, `archie_core/performance_monitor.py` (if used), logging config.  
      WHY: Catch abusive batches and surface Percy traffic health.  
      HOW: Add request size limit for `/api/memory/sync/from_percy`, log batch metrics (stored, skipped, device_id, duration), 429 on overload.

- [x] Runtime/config docs for Pi deployment  
      WHERE: `docs/archie_memory_migration_plan.md` (done) + optionally `DEPLOYMENT_GUIDE.md` link.  
      WHY: Smooth Pi setup for Percy integration.  
      HOW: Add env vars, commands, and service notes (already captured; cross-link).

- [ ] Tests for new surfaces  
      WHERE: `tests/test_memory_api.py` (new) or expand `tests/test_memory_manager.py`, `tests/test_db.py`, `tests/test_main_api.py`.  
      WHY: Guard schema additions, search filters, and sync behavior.  
      HOW: Fixtures for device auth token, sample Percy batch with plugin metadata, search assertions on plugin/time filters, regression for legacy endpoints forwarding.
