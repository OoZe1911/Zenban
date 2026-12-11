# Zenban

![Zenban board](docs/ZenBan-screenshot.png)

A deliberately simple kanban board (Zen + Kanban) for a small team.
Three fixed columns (To Do, In Progress, Done), plus a Backlog and an Archive.

Stack: Python / Flask, SQLite, vanilla HTML/CSS/JS.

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
| `ZENBAN_LOG_FILE` | unset (terminal)      | Log file, rotated at 5 MB, 3 old files kept |

### In the background (server)

```bash
./start.sh    # keeps running after you log out; does nothing if already running
./stop.sh     # stops it (forced after 10 s)
```

- Logs go to `logs/zenban.log`. The file is rotated at 5 MB and the 3 previous
  files are kept (`zenban.log.1` to `.3`), so they never fill the disk.
- `logs/startup.log` only holds what is printed before logging starts, such as a
  crash at startup. It is emptied at each start.
- The scripts find the process by the path of this folder's `run.py`, so they
  never touch another program.
- Set the variables above before `./start.sh` if needed, e.g. `ZENBAN_PORT=8001 ./start.sh`.

## Serve under a path prefix (reverse proxy)

Zenban only uses relative paths, so it works at the root of a server or under
any prefix, with no setting. Example with [Caddy](https://caddyserver.com),
serving it at `http://<server>/zenban/`:

```
:80 {
    redir /zenban /zenban/

    handle_path /zenban/* {
        reverse_proxy 127.0.0.1:8000
    }
}
```

The trailing slash matters: `/zenban` must redirect to `/zenban/`, as above.
After an update, force a reload in the browser (Cmd+Shift+R) to get the new scripts.

## Reset the database

Delete every card (asks for confirmation; keys restart at ZEN-1). The server can stay running:

```bash
./venv/bin/python tools/reset_db.py          # or --yes to skip the question
```

## Fake data for testing

Add 20 fake cards in each status (backlog, To Do, In Progress, Done, archived), about 4 in 10 with a due date around today. Existing cards are kept:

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
  "due_date": "2026-12-24 or null",
  "status": "backlog | todo | in_progress | done | archived", "position": 0,
  "created_at": "2026-12-08T17:41:46Z", "updated_at": "2026-12-08T17:41:46Z"
}
```

| Method & path                | Body                                                     | Notes |
|------------------------------|----------------------------------------------------------|-------|
| `GET /api/cards`             | –                                                        | Filter with `?status=todo&status=done`. Sorted by status, then position. |
| `GET /api/cards/<id>`        | –                                                        | |
| `POST /api/cards`            | `title` (required), `description`, `priority`, `assignee`, `due_date`, `status` | `status` is `todo` (default) or `backlog`. Added at the end of the list. Priority defaults to `low`. `due_date` is `YYYY-MM-DD`, or `null` / `""` for none. |
| `PATCH /api/cards/<id>`      | any of `title`, `description`, `priority`, `assignee`, `due_date` | Updates `updated_at` only if a value really changes. |
| `POST /api/cards/<id>/move`  | `status` (required), `position` (0-based, optional)      | Drag & drop, archive, restore, backlog ↔ To Do. No `position` = end of list. `updated_at` changes only when the status changes. |
| `DELETE /api/cards/<id>`     | –                                                        | Archived cards only (otherwise `409`). |

Errors are JSON: `{"error": "..."}` with status `400`, `404`, `405` or `409`.
