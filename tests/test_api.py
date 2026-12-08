def titles(client, status):
    return [c["title"] for c in client.get(f"/api/cards?status={status}").get_json()]


def positions(client, status):
    return [c["position"] for c in client.get(f"/api/cards?status={status}").get_json()]


def move(client, card_id, **body):
    return client.post(f"/api/cards/{card_id}/move", json=body)


# --- create ---------------------------------------------------------------

def test_create_defaults(create):
    card = create("  Set up SQLite  ")
    assert card["key"] == f"ZEN-{card['id']}"
    assert card["title"] == "Set up SQLite"
    assert card["status"] == "todo"
    assert card["priority"] == "low"
    assert card["assignee"] == ""
    assert card["description"] == ""
    assert card["position"] == 0
    assert card["created_at"] == card["updated_at"]


def test_create_all_fields_in_backlog(create):
    card = create("Deploy", description="line 1\nline 2", priority="high",
                  assignee="Alice", status="backlog")
    assert (card["status"], card["priority"], card["assignee"]) == ("backlog", "high", "Alice")
    assert card["description"] == "line 1\nline 2"


def test_new_cards_go_to_the_end(client, create):
    create("one")
    create("two")
    assert titles(client, "todo") == ["one", "two"]
    assert positions(client, "todo") == [0, 1]


def test_create_validation(client):
    cases = [
        {"title": ""},
        {"title": "   "},
        {},
        {"title": 42},
        {"title": "x" * 201},
        {"title": "ok", "priority": "urgent"},
        {"title": "ok", "status": "done"},        # only todo / backlog at creation
        {"title": "ok", "position": 3},           # unknown field
    ]
    for body in cases:
        resp = client.post("/api/cards", json=body)
        assert resp.status_code == 400, body
        assert "error" in resp.get_json()


def test_create_requires_json_object(client):
    assert client.post("/api/cards", data="nope").status_code == 400
    assert client.post("/api/cards", json=["title"]).status_code == 400


# --- read -----------------------------------------------------------------

def test_list_and_filter(client, create):
    create("a")
    create("b", status="backlog")
    create("c")
    assert len(client.get("/api/cards").get_json()) == 3
    assert titles(client, "todo") == ["a", "c"]
    both = client.get("/api/cards?status=todo&status=backlog").get_json()
    assert {c["title"] for c in both} == {"a", "b", "c"}
    assert client.get("/api/cards?status=nope").status_code == 400


def test_get_one_and_not_found(client, create):
    card = create("a")
    assert client.get(f"/api/cards/{card['id']}").get_json() == card
    resp = client.get("/api/cards/999")
    assert resp.status_code == 404
    assert "error" in resp.get_json()


# --- update ---------------------------------------------------------------

def test_update_fields_changes_updated_at(client, create):
    card = create("a")
    resp = client.patch(f"/api/cards/{card['id']}",
                        json={"title": "b", "priority": "medium", "assignee": "Bob"})
    updated = resp.get_json()
    assert resp.status_code == 200
    assert (updated["title"], updated["priority"], updated["assignee"]) == ("b", "medium", "Bob")
    assert updated["created_at"] == card["created_at"]
    assert updated["updated_at"] > card["updated_at"]


def test_update_with_same_values_keeps_updated_at(client, create):
    card = create("a")
    updated = client.patch(f"/api/cards/{card['id']}", json={"title": "a"}).get_json()
    assert updated["updated_at"] == card["updated_at"]


def test_update_validation(client, create):
    card = create("a")
    url = f"/api/cards/{card['id']}"
    assert client.patch(url, json={}).status_code == 400
    assert client.patch(url, json={"title": ""}).status_code == 400
    assert client.patch(url, json={"status": "done"}).status_code == 400  # use /move
    assert client.patch("/api/cards/999", json={"title": "x"}).status_code == 404


# --- move -----------------------------------------------------------------

def test_move_to_other_column(client, create):
    a, b, c = create("a"), create("b"), create("c")
    create("x")
    y = create("y")
    move(client, y["id"], status="in_progress")

    resp = move(client, b["id"], status="in_progress", position=0)
    moved = resp.get_json()
    assert resp.status_code == 200
    assert moved["status"] == "in_progress"
    assert moved["updated_at"] > b["updated_at"]
    assert titles(client, "in_progress") == ["b", "y"]
    assert positions(client, "in_progress") == [0, 1]
    # source column is renumbered without gaps
    assert titles(client, "todo") == ["a", "c", "x"]
    assert positions(client, "todo") == [0, 1, 2]


def test_reorder_in_same_column_keeps_updated_at(client, create):
    a, b, c = create("a"), create("b"), create("c")
    moved = move(client, c["id"], status="todo", position=0).get_json()
    assert titles(client, "todo") == ["c", "a", "b"]
    assert moved["updated_at"] == c["updated_at"]
    move(client, c["id"], status="todo", position=2)
    assert titles(client, "todo") == ["a", "b", "c"]


def test_move_without_position_goes_to_end_and_position_is_clamped(client, create):
    a = create("a")
    create("d1", status="backlog")
    move(client, a["id"], status="backlog")
    assert titles(client, "backlog") == ["d1", "a"]
    b = create("b")
    move(client, b["id"], status="backlog", position=99)
    assert titles(client, "backlog") == ["d1", "a", "b"]


def test_archive_restore_and_backlog_flow(client, create):
    card = create("idea", status="backlog")
    assert move(client, card["id"], status="todo").get_json()["status"] == "todo"
    assert move(client, card["id"], status="archived").get_json()["status"] == "archived"
    assert move(client, card["id"], status="done").get_json()["status"] == "done"
    assert move(client, card["id"], status="backlog").get_json()["status"] == "backlog"


def test_move_validation(client, create):
    card = create("a")
    assert move(client, card["id"]).status_code == 400
    assert move(client, card["id"], status="nope").status_code == 400
    assert move(client, card["id"], status="done", position=-1).status_code == 400
    assert move(client, card["id"], status="done", position="1").status_code == 400
    assert move(client, card["id"], status="done", position=True).status_code == 400
    assert move(client, 999, status="done").status_code == 404


# --- delete ---------------------------------------------------------------

def test_delete_only_archived(client, create):
    card = create("a")
    resp = client.delete(f"/api/cards/{card['id']}")
    assert resp.status_code == 409
    assert "error" in resp.get_json()

    move(client, card["id"], status="archived")
    assert client.delete(f"/api/cards/{card['id']}").status_code == 204
    assert client.get(f"/api/cards/{card['id']}").status_code == 404
    assert client.delete(f"/api/cards/{card['id']}").status_code == 404


def test_ids_are_never_reused(client, create):
    first = create("a")
    move(client, first["id"], status="archived")
    client.delete(f"/api/cards/{first['id']}")
    assert create("b")["id"] > first["id"]


# --- misc -----------------------------------------------------------------

def test_unknown_api_route_returns_json(client):
    resp = client.get("/api/nope")
    assert resp.status_code == 404
    assert "error" in resp.get_json()
    resp = client.put("/api/cards")
    assert resp.status_code == 405
    assert "error" in resp.get_json()
