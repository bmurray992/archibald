"""Tests for the Percy v2.2 Phase 36 -> Archie /api/memory/upsert single-entity endpoint.

Percy's Calendar/Tasks/Contacts/Finance plugins POST a flexible payload of the form:

    {
      "entity_type": "event"|"task"|"email_thread"|"contact"|"transaction",
      "plugin_name": "calendar"|"tasks"|"contacts"|"finance"|...,
      "device_id": "percy",
      "data": { source_id, title, ... domain-specific fields ... }
    }

These tests exercise that shape against the real (non-mocked) MemoryManager so
we lock in end-to-end persistence into the SQLite `entities` table.
"""
import os
import sys
import tempfile
import types

import pytest


# Provide a lightweight stub for `schedule` so importing the app doesn't require
# the real dependency in test environments.
class _SchedStub:
    def every(self): return self
    def day(self): return self
    def at(self, *_a, **_kw): return self
    def do(self, *_a, **_kw): return self
    def sunday(self): return self
    def month(self): return self
    def run_pending(self): return None


sys.modules.setdefault("schedule", _SchedStub())


@pytest.fixture(autouse=True)
def _isolate_storage(monkeypatch):
    """Each test gets a fresh tempdir so writes are isolated."""
    tmp = tempfile.mkdtemp()
    monkeypatch.setenv("ARCHIE_DATA_ROOT", tmp)
    # Reset memory_api singleton so it picks up the new ARCHIE_DATA_ROOT
    import archie_core.memory_api as memory_api_mod
    monkeypatch.setattr(memory_api_mod, "_memory_manager", None)
    yield


@pytest.fixture
def auth_bypass():
    """Replace the global DeviceAuthManager with a permissive mock."""
    from unittest.mock import MagicMock
    import archie_core.auth as auth_mod

    mock = MagicMock()

    def _verify(token, scope=None):
        if token == "testtoken":
            return {
                "device_id": "percy",
                "device_name": "percy",
                "scopes": ["memory.write", "memory.read"],
                "council_member": "percy",
            }
        return None

    mock.verify_device_token.side_effect = _verify
    mock.verify_message_signature.return_value = True

    original = auth_mod._device_auth_manager
    auth_mod._device_auth_manager = mock
    yield mock
    auth_mod._device_auth_manager = original


@pytest.fixture
def client(auth_bypass):
    from fastapi.testclient import TestClient
    from api.main import app
    return TestClient(app)


HEADERS = {"Authorization": "Bearer testtoken"}


# ---------- Per-entity-type tests ----------

def test_upsert_event(client):
    payload = {
        "entity_type": "event",
        "plugin_name": "calendar",
        "device_id": "percy",
        "data": {
            "source_id": "evt_001",
            "title": "Team Standup",
            "description": "Daily standup",
            "start_time": "2026-05-04T10:00:00Z",
            "end_time": "2026-05-04T10:30:00Z",
            "location": "Zoom",
            "attendees": ["alice", "bob"],
            "occurred_at": "2026-05-04T09:00:00Z",
        },
    }
    resp = client.post("/api/memory/upsert", json=payload, headers=HEADERS)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["success"] is True
    assert body["data"]["entity_id"] == "calendar:evt_001"


def test_upsert_task(client):
    payload = {
        "entity_type": "task",
        "plugin_name": "tasks",
        "device_id": "percy",
        "data": {
            "source_id": "task_42",
            "title": "Buy milk",
            "status": "todo",
            "priority": "high",
            "due_date": "2026-05-10T12:00:00Z",
            "occurred_at": "2026-05-04T08:00:00Z",
        },
    }
    resp = client.post("/api/memory/upsert", json=payload, headers=HEADERS)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["success"] is True
    assert body["data"]["entity_id"] == "tasks:task_42"


def test_upsert_contact(client):
    payload = {
        "entity_type": "contact",
        "plugin_name": "contacts",
        "device_id": "percy",
        "data": {
            "source_id": "7",
            "name": "Alice Smith",
            "emails": ["alice@example.com"],
            "phones": ["555-1234"],
            "organization": "Acme",
            "occurred_at": "2026-05-04T09:00:00Z",
        },
    }
    resp = client.post("/api/memory/upsert", json=payload, headers=HEADERS)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["success"] is True
    assert body["data"]["entity_id"] == "contacts:7"


def test_upsert_transaction(client):
    payload = {
        "entity_type": "transaction",
        "plugin_name": "finance",
        "device_id": "percy",
        "data": {
            "source_id": "txn_99",
            "description": "Coffee",
            "amount": 4.50,
            "account": "checking",
            "category": "food",
            "date": "2026-05-04",
            "occurred_at": "2026-05-04T07:30:00Z",
        },
    }
    resp = client.post("/api/memory/upsert", json=payload, headers=HEADERS)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["success"] is True
    assert body["data"]["entity_id"] == "finance:txn_99"


def test_upsert_email_thread(client):
    payload = {
        "entity_type": "email_thread",
        "plugin_name": "gmail",
        "device_id": "percy",
        "data": {
            "source_id": "thread_001",
            "subject": "Project update",
            "participants": ["x@y.com", "y@z.com"],
            "first_ts": "2026-05-04T07:00:00Z",
            "last_ts": "2026-05-04T08:00:00Z",
            "message_count": 3,
            "occurred_at": "2026-05-04T08:00:00Z",
        },
    }
    resp = client.post("/api/memory/upsert", json=payload, headers=HEADERS)
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["success"] is True
    assert body["data"]["entity_id"] == "gmail:thread_001"


# ---------- Persistence verification ----------

def test_upsert_persists_and_is_searchable(client):
    """All 5 Percy entity types should be searchable after upsert."""
    payloads = [
        ("event", "calendar", "evt_001"),
        ("task", "tasks", "task_42"),
        ("contact", "contacts", "7"),
        ("transaction", "finance", "txn_99"),
        ("email_thread", "gmail", "thread_001"),
    ]
    for etype, plugin, sid in payloads:
        # Minimal payload — normalization fills the rest
        body = {
            "entity_type": etype,
            "plugin_name": plugin,
            "device_id": "percy",
            "data": {
                "source_id": sid,
                "title": f"Test {etype}",
                "subject": f"Test {etype}",
                "name": f"Test {etype}",
                "amount": 1.0,
                "account": "test",
                "participants": ["a@b.com"],
                "message_count": 1,
            },
        }
        r = client.post("/api/memory/upsert", json=body, headers=HEADERS)
        assert r.status_code == 200, f"{etype}: {r.text}"

    # All should be searchable
    r = client.get("/api/memory/search", headers=HEADERS)
    assert r.status_code == 200
    data = r.json()["data"]
    types_found = {e["type"] for e in data["entities"]}
    assert types_found == {"event", "task", "contact", "transaction", "email_thread"}


# ---------- Backward compatibility ----------

def test_upsert_legacy_strict_shape_still_works(client):
    """A note in the strict {type, entity, ...} shape must continue to work."""
    payload = {
        "type": "note",
        "entity": {
            "id": "note_legacy_1",
            "title": "Legacy note",
            "snippet": "from a non-Percy client",
            "tags": ["legacy"],
            "backlinks_count": 0,
            "source_paths": [],
        },
        "tags": ["legacy"],
        "sensitive": False,
    }
    resp = client.post("/api/memory/upsert", json=payload, headers=HEADERS)
    assert resp.status_code == 200, resp.text
    assert resp.json()["data"]["entity_id"] == "note_legacy_1"


# ---------- Auth ----------

def test_upsert_requires_auth(client):
    """Without a Bearer token, /api/memory/upsert must reject."""
    payload = {
        "entity_type": "task",
        "plugin_name": "tasks",
        "device_id": "percy",
        "data": {"source_id": "t", "title": "x"},
    }
    resp = client.post("/api/memory/upsert", json=payload)  # no headers
    assert resp.status_code in (401, 403)
