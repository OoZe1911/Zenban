import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import seed_demo  # noqa: E402


def test_seed_fills_every_status(app, client, monkeypatch):
    monkeypatch.setenv("ZENBAN_DB", app.config["DATABASE"])
    monkeypatch.setattr(sys, "argv", ["seed_demo.py", "--per-status", "3"])
    assert seed_demo.main() == 0

    cards = client.get("/api/cards").get_json()
    for status in ("backlog", "todo", "in_progress", "done", "archived"):
        in_status = [c for c in cards if c["status"] == status]
        assert len(in_status) == 3, status
        assert sorted(c["position"] for c in in_status) == [0, 1, 2]
    assert all(c["created_at"] <= c["updated_at"] for c in cards)
