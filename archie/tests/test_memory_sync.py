"""Tests for the Percy -> Archie memory sync endpoint
"""
import json
import base64
import uuid
import time
from typing import Dict, Any

import pytest
from fastapi.testclient import TestClient
import sys
import types

# Provide a lightweight stub for the `schedule` package used by archie_core.scheduler
# so tests can import the application without installing the real dependency.
class _SchedStub:
    def every(self):
        return self
    def day(self):
        return self
    def at(self, _time_str=None):
        return self
    def do(self, *args, **kwargs):
        return self
    def sunday(self):
        return self
    def month(self):
        return self
    def run_pending(self):
        return None

sys.modules.setdefault('schedule', _SchedStub())
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.backends import default_backend
from unittest.mock import MagicMock

import archie_core.auth as auth_mod
from api.main import app


def canonical_json(obj: Dict[str, Any]) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(',', ':')).encode('utf-8')


def sign_with_private(private_key, obj: Dict[str, Any]) -> str:
    payload = {k: obj[k] for k in obj.keys() if k != 'signature'}
    data = canonical_json(payload)
    sig = private_key.sign(
        data,
        padding.PSS(mgf=padding.MGF1(hashes.SHA256()), salt_length=padding.PSS.MAX_LENGTH),
        hashes.SHA256()
    )
    return base64.b64encode(sig).decode('utf-8')


@pytest.fixture
def test_keys():
    priv = rsa.generate_private_key(public_exponent=65537, key_size=2048, backend=default_backend())
    pub_pem = priv.public_key().public_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode()
    return priv, pub_pem


def make_sample_entry(i: int) -> Dict[str, Any]:
    now = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())
    eid = f"note_test_{int(time.time())}_{i}"
    return {
        'type': 'note',
        'entity': {
            'id': eid,
            'title': f"Note {i}",
            'snippet': 'Sample note',
            'tags': ['test'],
            'backlinks_count': 0,
            'source_paths': [],
            'word_count': 5,
            'language': 'en',
            'created': now,
            'updated': now
        },
        'tags': ['test'],
        'sensitive': False,
        'metadata': {'zone': 1}
    }


def setup_mock_auth_and_token(device_id='device_test'):
    """Create a mock DeviceAuthManager and a test token string to use in Authorization header."""
    mock_auth = MagicMock()

    # verify_device_token should accept the test token
    def verify_device_token(token, required_scope=None):
        if token == 'testtoken':
            return {'device_id': device_id, 'device_name': 'test_percy', 'scopes': ['memory.sync'], 'council_member': None}
        return None

    mock_auth.verify_device_token.side_effect = verify_device_token

    # verify_message_signature: will be set per-test to a callable on the mock
    mock_auth.verify_message_signature.return_value = True

    # Replace global instance
    auth_mod._device_auth_manager = mock_auth
    return mock_auth


def test_sync_from_percy_happy_path(test_keys, monkeypatch):
    priv, pub_pem = test_keys

    # Setup mock auth and token
    mock_auth = setup_mock_auth_and_token()

    # Create a mock memory manager with async upsert_entity
    class MockMM:
        async def upsert_entity(self, entity_type, entity_data, tags=None, sensitive=False, device_id=None):
            return entity_data.get('id')

    monkeypatch.setattr('archie_core.memory_api.get_memory_manager', lambda: MockMM())

    # Make batch
    batch = {
        'batch_id': str(uuid.uuid4()),
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'entries': [make_sample_entry(1)]
    }

    # Sign using private key
    batch['signature'] = sign_with_private(priv, batch)

    client = TestClient(app)
    headers = {'Authorization': 'Bearer testtoken'}
    resp = client.post('/api/memory/sync/from_percy', json=batch, headers=headers)

    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data['success'] is True
    assert len(data['data']['stored_ids']) == 1


def test_sync_from_percy_invalid_signature(test_keys, monkeypatch):
    priv, pub_pem = test_keys

    # Setup mock auth but force signature verification to fail
    mock_auth = setup_mock_auth_and_token()
    mock_auth.verify_message_signature.return_value = False

    # Memory manager not reached; still patch to avoid errors
    class MockMM:
        async def upsert_entity(self, *args, **kwargs):
            return 'should-not-be-called'

    monkeypatch.setattr('archie_core.memory_api.get_memory_manager', lambda: MockMM())

    batch = {
        'batch_id': str(uuid.uuid4()),
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'entries': [make_sample_entry(2)]
    }
    batch['signature'] = sign_with_private(priv, batch)

    client = TestClient(app)
    headers = {'Authorization': 'Bearer testtoken'}
    resp = client.post('/api/memory/sync/from_percy', json=batch, headers=headers)

    assert resp.status_code == 401


def test_sync_from_percy_archive_opt_out(test_keys, monkeypatch):
    priv, pub_pem = test_keys
    mock_auth = setup_mock_auth_and_token()

    class MockMM:
        async def upsert_entity(self, entity_type, entity_data, tags=None, sensitive=False, device_id=None):
            return entity_data.get('id')

    monkeypatch.setattr('archie_core.memory_api.get_memory_manager', lambda: MockMM())

    entry = make_sample_entry(3)
    entry['metadata']['archive_opt_out'] = True

    batch = {
        'batch_id': str(uuid.uuid4()),
        'timestamp': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        'entries': [entry]
    }
    batch['signature'] = sign_with_private(priv, batch)

    client = TestClient(app)
    headers = {'Authorization': 'Bearer testtoken'}
    resp = client.post('/api/memory/sync/from_percy', json=batch, headers=headers)

    assert resp.status_code == 200
    data = resp.json()
    assert data['success'] is True
    assert len(data['data']['stored_ids']) == 0
    assert len(data['data']['skipped']) == 1
