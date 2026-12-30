#!/usr/bin/env python3
"""Archie as Percy's memory and nothing else.

It has no web pages, logins, files or backups, and answers only on this machine.
Everything it keeps is in ~/.archie, or in ARCHIE_HOME. Percy's nightly backup saves it.

    python memory_server.py
"""
import logging
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict

HOME = Path(os.getenv("ARCHIE_HOME") or Path.home() / ".archie")


def saved_key(name: str) -> str:
    """A key only this account can read, made the first time it is needed."""
    HOME.mkdir(mode=0o700, parents=True, exist_ok=True)
    path = HOME / name
    try:
        file = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    except FileExistsError:
        key = path.read_text().strip()
        if not key:
            raise SystemExit(f"{path} is empty. Delete it and start Archie again.")
        return key
    key = secrets.token_urlsafe(48)
    with os.fdopen(file, "w") as out:
        out.write(key + "\n")
    return key


# The modules below read these when they are imported
os.environ["ARCHIE_SECRET_KEY"] = saved_key("secret-key")
os.environ["ARCHIE_PAIRING_KEY"] = saved_key("pairing-key")
os.environ["ARCHIE_DATA_ROOT"] = str(HOME / "storage")

from fastapi import Depends, FastAPI  # noqa: E402

from archie_core import memory_api, pairing  # noqa: E402
from archie_core.auth import require_device_auth  # noqa: E402
from archie_core.database_migrator import get_events_migrator, get_state_migrator  # noqa: E402
from archie_core.schema_verifier import verify_all  # noqa: E402


@asynccontextmanager
async def lifespan(app: FastAPI):
    get_state_migrator().migrate()
    get_events_migrator().migrate()
    verify_all()
    yield


app = FastAPI(title="Archie", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(pairing.router)
app.include_router(memory_api.router)


@app.get("/system/status")
async def status():
    return {"status": "ok"}


@app.get("/system/metrics")
async def metrics(device: Dict[str, Any] = Depends(require_device_auth("memory.read"))):
    db = memory_api.get_memory_manager().db
    stats = db.get_stats()
    last = db.connection.execute(
        "SELECT strftime('%Y-%m-%dT%H:%M:%SZ', MAX(updated), 'unixepoch') FROM entities"
    ).fetchone()[0]
    return {
        "entity_counts": stats["entities_by_type"],
        "last_activity": last,
        "storage": {"total_bytes": stats["database_size_bytes"]},
    }


if __name__ == "__main__":
    import uvicorn

    logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(message)s")
    port = int(os.getenv("ARCHIE_PORT", "8090"))
    uvicorn.run(app, host="127.0.0.1", port=port, access_log=False)
