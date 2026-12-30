"""Ways into the full app that were open and must stay shut."""
import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("ARCHIE_DATA_ROOT", str(tmp_path))
    from api.main import app

    return TestClient(app, follow_redirects=False)


def test_the_built_in_test_session_no_longer_opens_the_archive(client):
    # Straight to the page: with the new interface built, another route hides it
    import asyncio
    from starlette.requests import Request
    from api.endpoints.web import archivist_interface

    cookie = b'archie_session="Bearer test_token_admin"'
    request = Request({"type": "http", "method": "GET", "path": "/", "headers": [(b"cookie", cookie)], "query_string": b""})
    answer = asyncio.run(archivist_interface(request))
    assert answer.status_code == 302


def test_no_account_exists_until_its_password_is_set(monkeypatch):
    from api.endpoints.auth import get_users_from_env

    monkeypatch.delenv("ARCHIE_ADMIN_PASSWORD_HASH", raising=False)
    monkeypatch.delenv("ARCHIE_USER_PASSWORD_HASH", raising=False)
    assert get_users_from_env() == {}
    monkeypatch.setenv("ARCHIE_ADMIN_PASSWORD_HASH", "a-hash")
    assert list(get_users_from_env()) == ["admin"]


def test_pairing_is_closed_without_a_key(client, monkeypatch):
    monkeypatch.delenv("ARCHIE_PAIRING_KEY", raising=False)
    for headers in ({}, {"X-Archie-Pairing-Key": ""}):
        answer = client.post("/auth/register_device", json={"name": "percy"}, headers=headers)
        assert answer.status_code == 403


@pytest.mark.parametrize("value", [None, "", "dev-secret-key-change-in-production", "your-secret-key-here-change-this-in-production"])
def test_a_known_secret_is_never_used(value, monkeypatch):
    from archie_core.auth import secret_key

    monkeypatch.delenv("ARCHIE_SECRET_KEY", raising=False)
    if value is not None:
        monkeypatch.setenv("ARCHIE_SECRET_KEY", value)
    assert secret_key() != value
    assert len(secret_key()) >= 32
