# DB Consolidation Runbook

Archie's data layer was consolidated from three SQLite files
(`memory.db`, `long_memory.sqlite3`, `indexes/files.db`) into two —
`state.db` + `events.db`, both at `$ARCHIE_DATA_ROOT/db/` — over a series of
commits between 2026-06-08 and 2026-06-17. The consolidation script was
deleted after the cutover; this runbook captures the load-bearing context
that remained after that deletion.

`indexes/files.db` was intentionally **left untouched**. Folding it into
state.db requires reconciling its schema with the dormant `files` table
and was deferred to a separate project.

## Architecture

```
$ARCHIE_DATA_ROOT/db/
├── state.db      # 22 STATE tables + FTS5 virtual tables.
│                 # Mutable, hot. Memory, identity, settings, security
│                 # config, jobs, council membership.
└── events.db     # 3 EVENTS tables. Append-mostly. Audit log,
                  # pruning history, security notifications.
```

The split rule (a table belongs in EVENTS if all three hold):
1. Writes are append-only (no UPDATEs in normal operation)
2. Growth is monotonic with time; timestamp is part of the natural key
3. Losing the oldest N% of rows would not break the application

Everything else goes in STATE. FTS5 virtual tables live in state.db
alongside their content.

## Path discipline (the lasting fix)

Three mechanisms together keep schema drift from recurring.

### 1. Single path accessor

[archie_core/db_paths.py](../archie_core/db_paths.py) exposes
`get_state_db_path()`, `get_events_db_path()`, `get_files_db_path()`.
Every `sqlite3.connect(...)` in `archie_core/` and `api/` routes through
these. Inline filename literals (`state.db`, `events.db`, etc.) outside
that file are forbidden — enforced by
[tests/test_no_inline_db_paths.py](../tests/test_no_inline_db_paths.py).
Legitimate exceptions (tarball arcnames, log labels) carry a
`# noqa: db-path` marker.

Modules that span both stores — `security_manager.py`,
`security_rules.py` — open state.db as main and `ATTACH DATABASE`
events.db as the alias `events`. Their queries qualify audit_log as
`events.audit_log`; every other table stays unqualified.

### 2. Versioned schema migrations

All schema lives in numbered `.sql` files under
[archie_core/migrations/state/](../archie_core/migrations/state/) and
[archie_core/migrations/events/](../archie_core/migrations/events/). The
schema migrator (descendant of `DatabaseMigrator` in
[database_migrator.py](../archie_core/database_migrator.py)) reads them in
lexical order and records each checksum in a `schema_migrations` table
local to each DB.

Adding a column = writing a migration file. Optional sidecar `NNN_*.py`
for data transforms beyond pure DDL.

### 3. Boot-time schema verifier

[archie_core/schema_verifier.py](../archie_core/schema_verifier.py) reads
hand-written declared schemas from
[archie_core/schema_declared.py](../archie_core/schema_declared.py) and
compares against actual schema via `PRAGMA table_info` on each DB. Boot
fails with a readable diff on any missing table or column.

The declared schema is **not** derived from migration files — that
independence is deliberate, so that bypassing the migrator (manual
`ALTER TABLE` to "fix it quickly") cannot pass silently.

Boot order in lifespan ([api/main.py](../api/main.py)):
state migrator → events migrator → verifier → service init.

## Adding a future schema change

1. Write a new `NNN_description.sql` under the appropriate
   `archie_core/migrations/<store>/` directory.
   - Pick the next available number (lexical sort governs order)
   - Pure DDL: just CREATE/ALTER/DROP statements
   - Need data transforms? Add a sidecar `NNN_description.py` with a
     `post_apply(cursor)` function — runs in the same transaction
2. Update [archie_core/schema_declared.py](../archie_core/schema_declared.py)
   to reflect the post-migration state. **This is mandatory** — if you
   skip it, the verifier will fail the next boot.
3. Restart the service (locally first, then deploy).
4. Verifier confirms in the logs: `✅ [state-db] Schema verifier: matches
   declared schema`.

Do **not** ALTER TABLE by hand against the live DB. The verifier will
catch you and fail boot, but you'll have left the system in a
half-migrated state.

## Rollback procedure (cutover failed or post-cutover bug)

The original three files are preserved on the Pi at:
- `$ARCHIE_DATA_ROOT/db/long_memory.sqlite3.pre-consolidation`
- `$ARCHIE_HOME/database/memory.db.pre-consolidation`

These will not be deleted by the system. After 7 days of confirmed
healthy operation post-cutover (2026-06-24), they can be removed
manually:

```bash
rm /mnt/percy/archie/storage/db/long_memory.sqlite3.pre-consolidation*
rm /home/bwm9492/archibald/archie/database/memory.db.pre-consolidation*
```

To roll back the consolidation:

```bash
sudo systemctl stop archie

# Restore the original files
mv /mnt/percy/archie/storage/db/long_memory.sqlite3.pre-consolidation \
   /mnt/percy/archie/storage/db/long_memory.sqlite3
mv /home/bwm9492/archibald/archie/database/memory.db.pre-consolidation \
   /home/bwm9492/archibald/archie/database/memory.db
# (And the -wal / -shm sidecars if present)

# Revert past the consolidation commits
cd /home/bwm9492/archibald
git checkout <pre-Phase-1-commit>

sudo systemctl start archie
```

## What got deleted

After Phase 6 cleanup:
- `scripts/consolidate_dbs.py` — one-shot tool, lives in git history
- `scripts/pi_consolidation_discovery.sh` — one-shot tool, lives in git history
- `database/schema.sql` — superseded by 001_initial_consolidation_state.sql
- `database/migrations/` — the pre-consolidation migration directory;
  its lone `.sql` migration (Security Center columns) is now baked into
  the 001 events migration.
- `archie_core/database_migrator.py::AddForeignKeyConstraints` and
  `AddSecurityAuditIndexes` — the legacy Python migration classes that
  pre-dated `.sql` migrations.

## Commit map

The full series, post-rebase:

| Commit | Phase | Summary |
|--------|-------|---------|
| 6b75566 | 1 | `db_paths.py` accessor + CI grep gate |
| f0a18d2 | 2 | Schema migrator scaffolding + boot verifier |
| 81d2fb0 | 3a | `consolidate_dbs.py` + Pi discovery script |
| a5e8ac8 | 3c | `schema_declared.py` refined against Pi ground truth |
| 3c8536a | 3e | `001_initial_consolidation_{state,events}.sql` |
| 64820fc | 3f/g | dry-run + cutover implementations |
| 00ffb13 | 5 | db_paths.py flipped; 7 modules rerouted |
| 0497cc9 | 5 hotfix | cutover `--out` arg, stale-file cleanup, drop legacy migrator |

Phase 4 (dry-run validation against the live Pi DBs) and Phase 5b
(cutover execution on the Pi) had no code changes — they were operational
steps. The dry-run report and cutover `CONSOLIDATION_RESULT.json` were
written to `/tmp/` on the Pi and not committed.
