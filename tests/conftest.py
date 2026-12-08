import itertools

import pytest

from zenban import cards, create_app


@pytest.fixture
def app(tmp_path):
    return create_app({"TESTING": True, "DATABASE": str(tmp_path / "test.db")})


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture(autouse=True)
def fake_clock(monkeypatch):
    """Each call to _now() returns a later timestamp, so date changes are visible."""
    ticks = itertools.count()
    monkeypatch.setattr(
        cards, "_now", lambda: f"2026-12-08T10:{next(ticks):02d}:00Z")


@pytest.fixture
def create(client):
    def _create(title="A card", **fields):
        resp = client.post("/api/cards", json={"title": title, **fields})
        assert resp.status_code == 201, resp.get_json()
        return resp.get_json()
    return _create
