"""The memory-only server, used the way Percy uses it, with nothing faked."""
import importlib
import sqlite3
import stat
import sys

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def server(tmp_path, monkeypatch):
    monkeypatch.setenv("ARCHIE_HOME", str(tmp_path / "home"))
    for name in ("ARCHIE_SECRET_KEY", "ARCHIE_PAIRING_KEY", "ARCHIE_DATA_ROOT"):
        monkeypatch.setenv(name, "")  # puts back what was there afterwards
        monkeypatch.delenv(name)
    kept = {n: m for n, m in sys.modules.items() if n.startswith(("archie_core", "memory_server"))}
    for name in kept:
        del sys.modules[name]
    yield importlib.import_module("memory_server")
    for name in [n for n in sys.modules if n.startswith(("archie_core", "memory_server"))]:
        del sys.modules[name]
    sys.modules.update(kept)


@pytest.fixture
def client(server):
    with TestClient(server.app) as client:
        yield client


@pytest.fixture
def key(client, tmp_path):
    return (tmp_path / "home/pairing-key").read_text().strip()


def pair(client, key, name="percy"):
    return client.post(
        "/auth/register_device", json={"name": name}, headers={"X-Archie-Pairing-Key": key}
    )


@pytest.fixture
def percy(client, key):
    return {"Authorization": f"Bearer {pair(client, key).json()['jwt']}"}


EVENT = {
    "entity_type": "event",
    "plugin_name": "calendar",
    "device_id": "percy",
    "data": {
        "source_id": "42",
        "title": "Furnace service",
        "start_time": "2027-01-04T10:00:00",
        "end_time": "2027-01-04T11:00:00",
        "occurred_at": "2026-12-30T12:00:00+00:00",
    },
}


def test_percy_can_pair_write_and_find_it_again(client, percy):
    saved = client.post("/api/memory/upsert", json=EVENT, headers=percy)
    assert saved.status_code == 200, saved.text
    found = client.get("/api/memory/search?query=furnace", headers=percy).json()["data"]
    assert [entity["payload"]["title"] for entity in found["entities"]] == ["Furnace service"]


def test_a_change_and_a_removal_reach_the_search(client, percy):
    def found(words):
        answer = client.get("/api/memory/search", params={"query": words}, headers=percy)
        return [entity["payload"]["title"] for entity in answer.json()["data"]["entities"]]

    client.post("/api/memory/upsert", json=EVENT, headers=percy)
    moved = {**EVENT, "data": {**EVENT["data"], "title": "Boiler service"}}
    assert client.post("/api/memory/upsert", json=moved, headers=percy).status_code == 200
    assert (found("furnace"), found("boiler")) == ([], ["Boiler service"])
    assert client.delete("/api/memory/event/calendar:42", headers=percy).status_code == 200
    assert found("boiler") == []


@pytest.mark.parametrize("words", ["sam@example.com", "Sam O'Neil", 'say "hi" (now)', "555-0100"])
def test_search_finds_people_and_takes_any_sign(client, percy, words):
    data = {"source_id": "1", "name": 'Sam O\'Neil', "emails": ["sam@example.com"], "phones": ["555-0100"]}
    data["notes"] = 'say "hi" (now)'
    contact = {"entity_type": "contact", "plugin_name": "contacts", "device_id": "percy", "data": data}
    assert client.post("/api/memory/upsert", json=contact, headers=percy).status_code == 200
    answer = client.get("/api/memory/search", params={"query": words}, headers=percy)
    assert answer.status_code == 200, answer.text
    assert answer.json()["data"]["total_count"] == 1


def test_metrics_have_what_percys_status_panel_shows(client, percy):
    client.post("/api/memory/upsert", json=EVENT, headers=percy)
    metrics = client.get("/system/metrics", headers=percy).json()
    assert metrics["entity_counts"] == {"event": 1}
    assert metrics["last_activity"]
    assert metrics["storage"]["total_bytes"] > 0


@pytest.mark.parametrize("wrong", ["", "guess"])
def test_pairing_needs_the_key(client, wrong):
    assert pair(client, wrong).status_code == 403
    assert client.post("/auth/register_device", json={"name": "percy"}).status_code == 403


@pytest.mark.parametrize(
    "method, path",
    [
        ("post", "/api/memory/upsert"),
        ("get", "/api/memory/search"),
        ("get", "/api/memory/stats"),
        ("get", "/system/metrics"),
        ("post", "/auth/renew_device"),
    ],
)
def test_nothing_but_the_status_answers_without_a_token(client, method, path):
    json = {"json": EVENT} if method == "post" else {}
    assert getattr(client, method)(path, **json).status_code == 401
    assert client.get("/system/status").json() == {"status": "ok"}


def test_a_token_made_with_the_old_built_in_key_is_refused(client, percy, server):
    import jwt

    claims = jwt.decode(percy["Authorization"][7:], options={"verify_signature": False})
    forged = jwt.encode(claims, "dev-secret-key-change-in-production", algorithm="HS256")
    answer = client.get("/system/metrics", headers={"Authorization": f"Bearer {forged}"})
    assert answer.status_code == 401


def test_a_blocked_device_is_refused_at_once(client, percy, tmp_path):
    with sqlite3.connect(tmp_path / "home/storage/db/state.db") as db:
        db.execute("UPDATE devices SET is_active = 0")
    assert client.get("/system/metrics", headers=percy).status_code == 401
    assert client.post("/auth/renew_device", headers=percy).status_code == 401


def test_pairing_again_keeps_one_percy(client, key):
    first, second = pair(client, key).json(), pair(client, key).json()
    assert first["device_id"] == second["device_id"]


def test_renewed_token_works(client, percy):
    new = client.post("/auth/renew_device", headers=percy).json()["jwt"]
    answer = client.get("/system/metrics", headers={"Authorization": f"Bearer {new}"})
    assert answer.status_code == 200


def test_the_keys_are_private_and_survive_a_restart(client, server, key, tmp_path):
    for name in ("pairing-key", "secret-key"):
        path = tmp_path / "home" / name
        assert stat.S_IMODE(path.stat().st_mode) == 0o600
        before = path.read_text()
        server.saved_key(name)
        assert path.read_text() == before


@pytest.mark.parametrize(
    "path",
    ["/", "/archivist", "/web/archivist", "/auth/login", "/storage/stats", "/backup/list", "/docs", "/openapi.json"],
)
def test_no_web_pages_logins_files_or_backups(client, path):
    assert client.get(path).status_code == 404


def test_several_requests_at_once(client, percy):
    from concurrent.futures import ThreadPoolExecutor

    def save(number):
        event = {**EVENT, "data": {**EVENT["data"], "source_id": str(number)}}
        return client.post("/api/memory/upsert", json=event, headers=percy).status_code

    with ThreadPoolExecutor(8) as pool:
        assert set(pool.map(save, range(60))) == {200}
    assert client.get("/system/metrics", headers=percy).json()["entity_counts"] == {"event": 60}
