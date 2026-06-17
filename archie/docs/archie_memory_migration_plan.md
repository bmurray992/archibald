> **⚠️ SUPERSEDED 2026-06-17.** The DB-architecture half of this document
> (single-file consolidation, FTS rebuild logic, classification rule) is
> superseded by the actual two-DB consolidation that shipped — see
> [db-consolidation-runbook.md](./db-consolidation-runbook.md) for the
> current layout (state.db + events.db) and how to evolve it. The
> Percy-interop sections (typed entities, signature verification, batch
> sync endpoint) still describe live behaviour.

# Archie Memory Migration Plan (Percy → Archie)

## 1) Current State Summary
- **APIs**:  
  - `api/main.py`: user-facing `/memory/store`, `/memory/search`, `/interaction/store` using `archie_core.memory_manager.MemoryManager` (SQLite `database/memory.db`, FTS, tags as CSV).  
  - `archie_core/memory_api.py`: typed `/api/memory` routes (upsert, search, get/delete, archive/restore, stats, `/api/memory/sync/from_percy` batch ingest). Uses `archie_core.db.Database` with unified `entities` + FTS, tags JSON.  
  - `archie_core/ingest_api.py`: `/api/ingest/*` health/email/statement/web-clip/batch with device auth.  
  - `archie_core/auth.py`: device registration `/api/auth/register_device`, JWT Bearer auth, scope enforcement, signature verification, token renew, device listing.
- **Models & Storage**:  
  - Typed entities in `archie_core/models.py` (`NoteSummary`, `Event`, `EmailThread`, `Task`, `HealthSummary`, `Transaction`, `MediaItem`, etc.). Wrapper `Entity` stored in SQLite `storage/db/long_memory.sqlite3` via `archie_core/db.py`.  
  - Schema includes `entities(id,type,payload,tags,assistant_id,sensitive,archived,created,updated)` with FTS triggers on payload text; `links`, `devices`, `files`, `jobs`, `settings`, audit log. No explicit plugin/domain field; tags carry semantics.  
  - Batch sync endpoint already exists (`/api/memory/sync/from_percy`) with signature validation per-device and metadata-driven sensitivity.
- **Auth/Security**:  
  - Device JWT with scopes (`memory.read`, `memory.write`, `memory.sync`, `ingest.*`, admin scopes).  
  - `require_device_auth` dependency on most core routes; CORS origins configurable via `ARCHIE_CORS_ORIGINS`.  
  - Signature verification for batch sync uses device public key (RSA ≥2048).
- **Gaps for Percy**:  
  - No first-class `plugin_name/domain`, `metadata` JSON, `occurred_at`, or `tags` filters in `api/main.py` legacy endpoints.  
  - Search filtering is limited (tags via CSV LIKE in legacy, no time range or plugin filter in unified API yet).  
  - No pagination/count accuracy; minimal error reporting; no per-device data partition beyond `assistant_id` and tags.

## 2) Target Architecture
- Percy treats Archie as the **remote long-term memory backend**.  
- Percy sends structured entries to `/api/memory/sync/from_percy` (batch) or `/api/memory/upsert` (single) using a versioned schema:  
  - Required: `type` (EntityType), `entity` payload, `tags`, `metadata` (JSON), `plugin_name`/`domain`, `occurred_at`, `assistant_id`/`device_id`, `sensitive`, `source` (chat/plugin/system).  
  - Optional: `content`/`text`/`title` within payload to keep FTS useful.  
  - Search: Percy calls `/api/memory/search` with query + filters (type, tags, plugin_name/domain, date range, device).
- Archie stores all incoming data in the unified `entities` table; legacy `/memory/*` endpoints remain as compatibility shims or forwarders to unified APIs.
- Device-scoped auth: each Percy instance registers as a device (auto-approve list already includes “percy”), receives JWT, signs batches with its RSA key.
- Hot/local Percy cache remains possible; Archie is the source of truth for long-term retention and cross-session recall.

## 3) Percy-Side Changes (what Archie expects)
- Percy must normalize every write through a client that calls `/api/auth/register_device` once, stores JWT + key, and then uses:  
  - `/api/memory/sync/from_percy` for batched writes (preferred).  
  - `/api/memory/upsert` for single urgent writes.  
  - `/api/memory/search` for retrieval with filters (query, type, tags, plugin/domain, time bounds).  
  - `/api/interaction/store` or map interactions into `EntityType.INTERACTION` via typed API (after entity support is added).
- Percy should attach `plugin_name`/`domain`, `metadata`, `tags`, `occurred_at`, and `assistant_id` on every request.
- Offline: Percy queues batches; on reconnect, retries `sync/from_percy` with signatures intact.

## 4) Archie-Side Changes Needed
1) **Model/Schema Extensions**  
   - Add `plugin_name` (TEXT), `domain` (TEXT), `metadata` (JSON), `occurred_at` (INTEGER) to `entities` table and FTS text composition.  
   - Indexes on `(plugin_name)`, `(domain)`, `(created)`, `(occurred_at)`, `(assistant_id)`, `(archived)`, and composite `(plugin_name, created)` for Percy filters.  
   - Extend `Entity` model and validators in `archie_core/models.py`; ensure `MemoryUpsertRequest` accepts `metadata`, `plugin_name`, `occurred_at`.
2) **API Enhancements**  
   - `archie_core/memory_api.py` search: accept `plugin_name`, `domain`, `assistant_id`, `occurred_since/until`; return accurate `total_count`.  
   - `MemoryManager.upsert_entity`: persist metadata + plugin/domain to DB; pass through to FTS.  
   - `/api/memory/sync/from_percy`: enforce per-entry `occurred_at`, store plugin/domain, include batch-level version.  
   - Legacy `/memory/store` and `/memory/search` in `api/main.py`: either forward to unified APIs or mark deprecated; add auth (`require_device_auth`) or Percy-only guard.  
   - Add `/api/memory/latest` (top N by `occurred_at`) and `/api/memory/tags` (list popular tags) if Percy needs quick context windows.
3) **Auth & Device Behavior**  
   - Confirm `DeviceAuthManager` scopes include `memory.search` (currently `memory.read`/`write`/`sync`); map Percy client scope usage accordingly.  
   - Add device-level rate limits for `/api/memory/sync/from_percy` in `api/middleware/security.py` if abuse is a risk.  
   - Provide token rotation endpoint or document renew flow (`/api/auth/renew` already exists).
4) **Search/Indexing**  
   - Update FTS triggers in `archie_core/db.py` to include new fields (metadata->stringified, plugin_name, domain, title/snippet/subject fallback).  
   - Optionally add vector index hook (future) with placeholder column or sidecar table to avoid schema churn later.
5) **Observability & Limits**  
   - Add request logging for sync batches (size, stored count, skipped) and per-device gauges.  
   - Enforce batch size limits (e.g., max 500 entries or 2MB per request) and field size limits on metadata.

## 5) Data Migration Strategy (Percy → Archie)
- **Export from Percy**: Percy emits batched entities grouped by plugin (chat logs, interactions, calendar, finance, recipes, news cache, tasks). Each batch signed and sent to `/api/memory/sync/from_percy`.  
- **Backfill order**: interactions/chat → calendar/tasks/reminders → finance → health → media/news/recipes → misc notes.  
- **Idempotency**: Percy should supply deterministic IDs (e.g., content hash + timestamp) so `upsert_entity` treats repeats as updates.  
- **Verification**: After each batch, Percy queries `/api/memory/search` with `since`/`until` and expected tags to confirm counts; Archie logs stored IDs and skips.  
- **Rollback**: If Percy detects mismatch, mark batch failed and requeue; Archie keeps `archived` flag for soft removal rather than hard deletes.

## 6) Sync/Fallback Behavior
- Real-time (preferred): Percy streams batches every few seconds/minutes; Archie stores immediately.  
- Offline: Percy queues locally; on reconnect, replay in order. Archie tolerates duplicates via deterministic IDs.  
- Conflicts: Latest `updated`/`occurred_at` wins; Percy is responsible for merging before sending.  
- Privacy: `sensitive` flag or `zone >=2` already triggers sensitive handling; extend to encrypt-at-rest if required (not yet implemented).  
- Performance: Rate-limit large batches; apply back-pressure via 429 with Retry-After.

## Archie Runtime Setup (Raspberry Pi)
- **System**: Raspberry Pi 4/5, 64-bit OS, ≥4GB RAM, fast SD or external SSD.  
- **Python**: 3.10+, `python -m venv .venv && source .venv/bin/activate`.  
- **Deps**: `pip install -r requirements.txt`. For limited RAM, use `--no-cache-dir`.  
- **Env vars**:  
  - `ARCHIE_DATA_ROOT=/home/pi/archie/storage`  
  - `ARCHIE_API_PORT=8090`  
  - `ARCHIE_SECRET_KEY=<strong-secret>`  
  - `ARCHIE_JWT_ISS=archie.local`  
  - `ARCHIE_CORS_ORIGINS=http://<mac-ip>:3000`  
  - `ARCHIE_DEVICE_ADMIN_EMAIL=<email>`  
  - Optional: `ARCHIE_ENV=production`, `ARCHIE_LOG_LEVEL=info`
- **Run**: `python run_archie.py` (uvicorn) or `uvicorn api.main:app --host 0.0.0.0 --port 8090`.  
- **Service**: systemd unit pointing at `.venv/bin/uvicorn api.main:app --host 0.0.0.0 --port 8090 --workers 1`.  
- **Persistence**: Ensure `storage/db/long_memory.sqlite3` and `storage/media_vault` on durable disk; mount external SSD if possible.

## Network Topology (Percy → Pi)
- Percy connects to `http://<pi-ip>:8090` (or `http://archie.local:8090` via mDNS).  
- Percy config: `ARCHIE_BASE_URL`, `ARCHIE_DEVICE_TOKEN`, `ARCHIE_DEVICE_PRIVATE_KEY_PATH`, `ARCHIE_DEVICE_ID`.  
- Dev toggle: `ARCHIE_ENV_TARGET=local|pi` to switch endpoints.

## Open Questions / Decisions
- Confirm final canonical entity schema fields Percy will send (exact metadata keys per plugin).  
- Decide whether to retire legacy `/memory/store` in `api/main.py` or shim it to typed API.  
- Do we need encryption-at-rest for `sensitive=True` rows? (currently plaintext).  
- Vector search roadmap: keep slots for embeddings or add later?  
- Batch size and rate limits acceptable for Percy’s throughput?
