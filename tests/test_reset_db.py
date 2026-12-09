import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import reset_db  # noqa: E402


@pytest.fixture
def run(app, monkeypatch):
    """Run tools/reset_db.py --yes against the test database."""
    monkeypatch.setenv("ZENBAN_DB", app.config["DATABASE"])
    monkeypatch.setattr(sys, "argv", ["reset_db.py", "--yes"])
    return reset_db.main


def archive_and_delete(client, card_id):
    client.post(f"/api/cards/{card_id}/move", json={"status": "archived"})
    assert client.delete(f"/api/cards/{card_id}").status_code == 204


def test_reset_deletes_cards_and_restarts_numbering(client, create, run):
    create("a")
    create("b")
    assert run() == 0
    assert client.get("/api/cards").get_json() == []
    assert create("c")["key"] == "ZEN-1"


def test_reset_restarts_numbering_when_no_cards_are_left(client, create, run):
    card = create("a")
    create("b")
    archive_and_delete(client, card["id"])
    archive_and_delete(client, card["id"] + 1)
    assert create("c")["key"] == "ZEN-3"   # the app itself never reuses keys
    archive_and_delete(client, card["id"] + 2)

    assert run() == 0
    assert create("d")["key"] == "ZEN-1"


def test_reset_on_a_fresh_database(create, run):
    assert run() == 0
    assert create("a")["key"] == "ZEN-1"
