"""Single source of truth for SQLite database file locations.

All modules that open SQLite connections in archie_core/ and api/ MUST route
through one of these accessors. Inline path construction is forbidden and
enforced by tests/test_no_inline_db_paths.py.

Post-Phase-5 wiring (current): three accessors map to the three active
SQLite files of the consolidated layout.

    get_state_db_path()   -> $ARCHIE_DATA_ROOT/db/state.db
                             STATE-shaped tables: entities (+ FTS5),
                             memory_entries (+ FTS5), interactions, patterns,
                             insights, devices, sessions, users, user_settings,
                             security_rules, lockdown_config, blocked_ips,
                             assistant_tokens, pairing_sessions, api_keys,
                             integrations, links, files, jobs, settings,
                             council_members, council_meetings.

    get_events_db_path()  -> $ARCHIE_DATA_ROOT/db/events.db
                             EVENTS-shaped tables: audit_log (with full
                             Security-Center column set), pruning_history,
                             security_notifications. Append-mostly; eligible
                             for separate backup cadence later.

    get_files_db_path()   -> storage_config.get_path("indexes", "files.db")
                             File-metadata DB used exclusively by
                             ArchieFileManager. Out of scope for the DB
                             consolidation work; folding into state.db is
                             deferred to a separate project.

Pre-cutover state (Phases 1–4 of the consolidation work) had a
`get_legacy_db_path()` returning the project-local `database/memory.db`.
That file is renamed to `memory.db.pre-consolidation` by
scripts/consolidate_dbs.py cutover and its contents fold into state.db +
events.db. The accessor is deleted in this commit; per-module callers
re-route to state or events as classified by the 001 migrations.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Optional, Union

_DEFAULT_DATA_ROOT = "./storage"


def get_state_db_path(data_root: Optional[Union[str, Path]] = None) -> Path:
    """Path to the state database (state.db).

    When called without arguments, resolves from $ARCHIE_DATA_ROOT
    (defaulting to ./storage). When `data_root` is passed explicitly, uses
    that as the root — supports the Database(data_root=...) constructor and
    tests that override paths.
    """
    if data_root is None:
        data_root = os.getenv("ARCHIE_DATA_ROOT", _DEFAULT_DATA_ROOT)
    return Path(data_root) / "db" / "state.db"


def get_events_db_path(data_root: Optional[Union[str, Path]] = None) -> Path:
    """Path to the events database (events.db).

    Co-located with state.db under $ARCHIE_DATA_ROOT/db/. Separate file so
    its append-mostly write pattern doesn't contend with hot-state queries
    for the same WAL, and so its backup cadence can be tuned independently
    (or it can be shipped off-box later) without affecting state.db.
    """
    if data_root is None:
        data_root = os.getenv("ARCHIE_DATA_ROOT", _DEFAULT_DATA_ROOT)
    return Path(data_root) / "db" / "events.db"


def get_files_db_path() -> Path:
    """Path to the file-metadata database (indexes/files.db).

    Used exclusively by ArchieFileManager for the /storage/* endpoints
    (upload, download, search, dedupe, tier moves). Schema is independent
    of state.db's dormant `files` table; folding the two together is a
    separate project, not part of this consolidation.

    Resolution mirrors file_manager.py's pre-refactor call:
    `get_storage_config().get_path("indexes", "files.db")`. The
    storage_config layer has its own path resolution (external_drive
    detection, project_root fallback) that does NOT consult
    $ARCHIE_DATA_ROOT — preserving that exact resolution is the whole point
    of routing through it here.
    """
    # Import is deferred to call time to avoid module-load-order coupling
    # with storage_config (which imports from archie_core paths).
    from archie_core.storage_config import get_storage_config
    return get_storage_config().get_path("indexes", "files.db")
