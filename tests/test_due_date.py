import sqlite3

import pytest

from zenban import create_app


def test_due_date_is_optional(create):
    assert create()["due_date"] is None


def test_create_with_due_date(create):
    assert create(due_date="2026-12-24")["due_date"] == "2026-12-24"


def test_set_change_and_clear_due_date(client, create):
    card = create()
    url = f"/api/cards/{card['id']}"

    set_ = client.patch(url, json={"due_date": "2027-01-15"}).get_json()
    assert set_["due_date"] == "2027-01-15"
    assert set_["updated_at"] > card["updated_at"]

    same = client.patch(url, json={"due_date": "2027-01-15"}).get_json()
    assert same["updated_at"] == set_["updated_at"]

    for empty in (None, ""):
        cleared = client.patch(url, json={"due_date": empty}).get_json()
        assert cleared["due_date"] is None


def test_other_changes_keep_the_due_date(client, create):
    card = create(due_date="2027-01-15")
    updated = client.patch(f"/api/cards/{card['id']}", json={"title": "Renamed"}).get_json()
    assert updated["due_date"] == "2027-01-15"
    moved = client.post(f"/api/cards/{card['id']}/move", json={"status": "done"}).get_json()
    assert moved["due_date"] == "2027-01-15"


@pytest.mark.parametrize("bad", ["2026-02-30", "24/12/2026", "2026-12-24T10:00:00", "2026-1-5", 20261224, True])
def test_due_date_validation(client, create, bad):
    resp = client.post("/api/cards", json={"title": "x", "due_date": bad})
    assert resp.status_code == 400
    assert "due_date" in resp.get_json()["error"]
    card = create()
    resp = client.patch(f"/api/cards/{card['id']}", json={"due_date": bad})
    assert resp.status_code == 400


def test_old_database_gets_the_column(tmp_path):
    """A zenban.db created before due dates existed keeps its cards and gains the column."""
    path = tmp_path / "old.db"
    conn = sqlite3.connect(path)
    conn.executescript("""
        CREATE TABLE card (
            id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
            description TEXT NOT NULL DEFAULT '', priority TEXT NOT NULL DEFAULT 'low',
            assignee TEXT NOT NULL DEFAULT '', status TEXT NOT NULL,
            position INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
        INSERT INTO card (title, status, position, created_at, updated_at)
            VALUES ('Old card', 'todo', 0, '2026-12-01T10:00:00Z', '2026-12-01T10:00:00Z');
    """)
    conn.close()

    client = create_app({"TESTING": True, "DATABASE": str(path)}).test_client()
    [card] = client.get("/api/cards").get_json()
    assert (card["title"], card["due_date"]) == ("Old card", None)
    resp = client.patch(f"/api/cards/{card['id']}", json={"due_date": "2027-03-01"})
    assert resp.get_json()["due_date"] == "2027-03-01"

    create_app({"TESTING": True, "DATABASE": str(path)})   # running the migration twice is fine
