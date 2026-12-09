# Zenban

A deliberately simple kanban board (Zen + Kanban) for a small team.
Three fixed columns (To Do, In Progress, Done), plus a Backlog and an Archive.

Stack: Python / Flask, SQLite, vanilla HTML/CSS/JS (coming next).

## Setup

```bash
python3 -m venv venv
./venv/bin/python -m pip install -r requirements-dev.txt
```

## Run

```bash
./venv/bin/python run.py          # http://127.0.0.1:8000
```

| Variable       | Default                  | Purpose               |
|----------------|--------------------------|-----------------------|
| `ZENBAN_DB`    | `zenban.db` (repo root)  | SQLite file           |
| `ZENBAN_HOST`  | `127.0.0.1`              | Listen address        |
| `ZENBAN_PORT`  | `8000`                   | Listen port           |
| `ZENBAN_DEBUG` | unset                    | `1` = Flask debug mode |

## Reset the database

Delete every card (asks for confirmation; keys restart at ZEN-1). The server can stay running:

```bash
./venv/bin/python tools/reset_db.py          # or --yes to skip the question
```

## Fake data for testing

Add 20 fake cards in each status (backlog, To Do, In Progress, Done, archived). Existing cards are kept:

```bash
./venv/bin/python tools/reset_db.py --yes    # optional: start again from ZEN-1
./venv/bin/python tools/seed_demo.py         # or --per-status 5
```

## Tests

```bash
./venv/bin/python -m pytest
```

## API

A card:

```json
{
  "id": 12, "key": "ZEN-12",
  "title": "Set up SQLite schema", "description": "",
  "priority": "low | medium | high", "assignee": "Alice",
  "status": "backlog | todo | in_progress | done | archived", "position": 0,
  "created_at": "2026-12-08T17:41:46Z", "updated_at": "2026-12-08T17:41:46Z"
}
```

| Method & path                | Body                                                     | Notes |
|------------------------------|----------------------------------------------------------|-------|
| `GET /api/cards`             | –                                                        | Filter with `?status=todo&status=done`. Sorted by status, then position. |
| `GET /api/cards/<id>`        | –                                                        | |
| `POST /api/cards`            | `title` (required), `description`, `priority`, `assignee`, `status` | `status` is `todo` (default) or `backlog`. Added at the end of the list. Priority defaults to `low`. |
| `PATCH /api/cards/<id>`      | any of `title`, `description`, `priority`, `assignee`    | Updates `updated_at` only if a value really changes. |
| `POST /api/cards/<id>/move`  | `status` (required), `position` (0-based, optional)      | Drag & drop, archive, restore, backlog ↔ To Do. No `position` = end of list. `updated_at` changes only when the status changes. |
| `DELETE /api/cards/<id>`     | –                                                        | Archived cards only (otherwise `409`). |

Errors are JSON: `{"error": "..."}` with status `400`, `404`, `405` or `409`.
