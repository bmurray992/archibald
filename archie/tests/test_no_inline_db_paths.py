"""Enforce path discipline: no inline SQLite DB filenames outside db_paths.py.

This test is the mechanical guarantee for the path-accessor contract introduced
in the DB consolidation work. Modules in archie_core/ and api/ that open SQLite
connections must route through archie_core/db_paths.py — never construct paths
inline.

Why this test exists: schema drift in Archie has historically been caused by
the same DB file being opened from multiple modules with slightly different
inline path constructions. Once paths diverge, schemas can diverge silently
(CREATE TABLE statements in one module not seeing INSERTs from another). This
test fails the build the moment anyone reintroduces an inline DB filename.

Exempt cases (carry an inline `# noqa: db-path` marker with rationale):
- backup_manager.py tarball arcnames + temp filenames during archive/restore
  (these are not paths to live DBs, they are filenames inside archives)
- A single pre-existing inconsistency in api/endpoints/system.py that uses a
  different env var (ARCHIE_DATABASE_PATH) — documented and slated for Phase 5

Phase 5 cutover plan: the literals in db_paths.py itself will change
(long_memory.sqlite3 → state.db, etc.) but the contract this test enforces
will remain — only db_paths.py knows the literal filenames.
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

# These literal filename fragments must not appear in archie_core/ or api/
# outside db_paths.py. The full filename strings are used because shorter
# fragments (".db") would generate too many false positives (env var names,
# tarball arcnames, comments mentioning the concept).
FORBIDDEN_LITERALS = (
    # Pre-consolidation filenames — only survive in tarball arcnames (with
    # `# noqa: db-path`) and the deleted-soon consolidation script.
    "memory.db",
    "long_memory.sqlite3",
    # Post-consolidation active filenames — only valid in db_paths.py itself.
    "state.db",
    "events.db",
    # Out-of-scope but in the same accessor module.
    "files.db",
)

# Allow opt-out via `# noqa: db-path` end-of-line comment when a literal is
# legitimately not a path to a live DB (e.g., tarball arcname).
NOQA_MARKER = "noqa: db-path"

# Directories whose every .py file is checked.
CHECKED_ROOTS = ("archie_core", "api")

# Files where the literals are allowed unconditionally — there is exactly one:
# the accessor module that owns these names.
ALLOWED_FILES = {"archie_core/db_paths.py"}


def _archie_root() -> Path:
    """Locate archie/ project root by walking up from this test file."""
    here = Path(__file__).resolve()
    # tests/test_no_inline_db_paths.py → archie/
    return here.parent.parent


def _iter_python_files() -> list[Path]:
    root = _archie_root()
    files: list[Path] = []
    for sub in CHECKED_ROOTS:
        base = root / sub
        if not base.exists():
            continue
        files.extend(p for p in base.rglob("*.py") if "__pycache__" not in p.parts)
    return files


def _violations_in(path: Path) -> list[tuple[int, str]]:
    rel = path.relative_to(_archie_root()).as_posix()
    if rel in ALLOWED_FILES:
        return []

    bad: list[tuple[int, str]] = []
    text = path.read_text(encoding="utf-8", errors="replace")
    for lineno, line in enumerate(text.splitlines(), start=1):
        if NOQA_MARKER in line:
            continue
        for needle in FORBIDDEN_LITERALS:
            # Match the filename surrounded by typical Python path delimiters
            # — quotes — to skip mere references in comments. (Lines with
            # comments will usually quote the filename too, but those are
            # almost always the legitimate noqa-marker case above.)
            if re.search(rf'["\']{re.escape(needle)}["\']', line):
                bad.append((lineno, line.rstrip()))
                break
    return bad


def test_no_inline_db_filenames_outside_db_paths() -> None:
    """Every SQLite DB filename in archie_core/ or api/ must live in db_paths.py.

    If this test fails, the offending line constructs an inline path to a
    live DB. Refactor it to call get_state_db_path(), get_legacy_db_path(),
    or get_files_db_path() from archie_core.db_paths. If the literal is
    legitimately not a path to a live DB (e.g. a tarball arcname), add
    `# noqa: db-path (reason)` to the line.
    """
    all_violations: dict[str, list[tuple[int, str]]] = {}
    for py in _iter_python_files():
        bad = _violations_in(py)
        if bad:
            all_violations[py.relative_to(_archie_root()).as_posix()] = bad

    if all_violations:
        msg_lines = [
            "Inline SQLite DB filenames found outside archie_core/db_paths.py.",
            "",
            "Refactor each offending line to use one of:",
            "  - archie_core.db_paths.get_state_db_path()",
            "  - archie_core.db_paths.get_events_db_path()",
            "  - archie_core.db_paths.get_files_db_path()",
            "",
            "If the literal is not a path to a live DB (e.g. tarball arcname),",
            "annotate the line with `# noqa: db-path (reason)`.",
            "",
            "Offending lines:",
        ]
        for rel, lines in sorted(all_violations.items()):
            for lineno, content in lines:
                msg_lines.append(f"  {rel}:{lineno}  {content}")
        pytest.fail("\n".join(msg_lines))
