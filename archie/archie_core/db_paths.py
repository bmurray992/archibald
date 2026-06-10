"""Single source of truth for SQLite database file locations.

All modules that open SQLite connections in archie_core/ and api/ MUST route
through one of these accessors. Inline path construction is forbidden and
enforced by tests/test_no_inline_db_paths.py.

Phase 1 wiring (current): three accessors map to the three active SQLite files
discovered during DB consolidation work. Each accessor reproduces *exactly*
the path resolution its source modules previously used inline — zero behavior
change.

    get_state_db_path()  -> $ARCHIE_DATA_ROOT/db/long_memory.sqlite3
                            (was inline in db.py:Database and module functions)
    get_legacy_db_path() -> <project_root>/database/memory.db
                            (was inline in 7 legacy modules as
                             Path(__file__).parent.parent / "database" / "memory.db")
    get_files_db_path()  -> storage_config.get_path("indexes", "files.db")
                            (was inline in file_manager.py)

Phase 5 cutover plan (future): get_legacy_db_path() and get_files_db_path()
are deleted. Their contents fold into get_state_db_path() (state-shaped
tables) or a new get_events_db_path() (audit_log, security events, perf
samples). Per-module re-routing happens in that commit.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Optional, Union

_DEFAULT_DATA_ROOT = "./storage"
_PROJECT_ROOT = Path(__file__).resolve().parent.parent


def get_state_db_path(data_root: Optional[Union[str, Path]] = None) -> Path:
    """Path to the state database (long_memory.sqlite3).

    Holds the live `entities` table with FTS5, `devices`, `sessions`, `jobs`,
    `snapshots`, `links`, and a (dormant, schema-mismatched) `files` table.

    When called without arguments, resolves from $ARCHIE_DATA_ROOT
    (defaulting to ./storage), matching the pre-refactor code in db.py.
    When `data_root` is passed explicitly, uses that as the root — supports
    the Database(data_root=...) constructor and tests that override paths.
    """
    if data_root is None:
        data_root = os.getenv("ARCHIE_DATA_ROOT", _DEFAULT_DATA_ROOT)
    return Path(data_root) / "db" / "long_memory.sqlite3"


def get_legacy_db_path() -> Path:
    """Path to the legacy memory database (memory.db).

    Holds memory_entries (legacy), interactions, patterns, insights,
    assistant_tokens, audit_log, security events, settings, pruning_history,
    login_attempts. Pre-refactor, the 7 legacy modules constructed this
    path as `Path(__file__).parent.parent / "database" / "memory.db"`. This
    accessor reproduces that path exactly — independent of $ARCHIE_DATA_ROOT,
    which the legacy modules did not consult.

    Phase 5 cutover splits this file: state-shaped tables merge into
    state.db, event-shaped tables (audit_log, security events, pruning_history,
    login_attempts) move to events.db. This accessor is deleted then and
    callers re-route per-table.
    """
    return _PROJECT_ROOT / "database" / "memory.db"


def get_files_db_path() -> Path:
    """Path to the file-metadata database (indexes/files.db).

    Used exclusively by ArchieFileManager for the /storage/* endpoints
    (upload, download, search, dedupe, tier moves). Schema is independent
    of and currently incompatible with the dormant `files` table in
    long_memory.sqlite3 — resolving that duplication is a Phase 5 concern.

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
