# CLAUDE.md

Zenban (Zen + Kanban) is a deliberately simple Trello-like board for a team of 3.
Guiding principle: **K.I.S.S.** Build small bricks one after the other, each one usable and tested before the next. Don't add features, dependencies or abstractions that weren't asked for.

## Working conventions

- Talk with the user in **French**. Everything in the product (UI text, code, comments, commit messages, docs) is in **English**.
- Run everything from the repo root with the venv's Python: `./venv/bin/python ...` (Python 3.15). Never commit `venv/`.
- Don't commit or push unless the user asks. They review changes in GitKraken first.
- Before starting a brick, check the plan with the user if anything in the spec is unclear.

## Commands

```bash
./venv/bin/python -m pip install -r requirements-dev.txt   # dependencies
./venv/bin/python run.py                                    # dev server on http://127.0.0.1:8000
./start.sh  /  ./stop.sh                                    # same server in the background (logs/zenban.log, rotated)
./venv/bin/python -m pytest                                 # tests (must stay green)
./venv/bin/python tools/reset_db.py                         # delete all cards (asks first; --yes to skip)
./venv/bin/python tools/seed_demo.py                        # add 20 fake cards per status (--per-status N)
```

Env vars: `ZENBAN_DB` (default `zenban.db` at repo root), `ZENBAN_HOST`, `ZENBAN_PORT` (default 8000; avoid 5000, used by macOS AirPlay), `ZENBAN_DEBUG=1`, `ZENBAN_LOG_FILE` (rotated log file, set by `start.sh`).

## Architecture

- **Backend**: Flask (chosen over FastAPI: pure Python, no build issues on 3.15, easy on Red Hat).
  - `zenban/__init__.py`: `create_app()`, JSON errors for `/api/*`.
  - `zenban/db.py`: SQLite (stdlib `sqlite3`), one connection per request, WAL mode, schema created at startup. Writes go through `transaction()` (`BEGIN IMMEDIATE`).
  - `zenban/cards.py`: all business rules and validation. Raises `ValidationError` (400), `NotFound` (404), `Conflict` (409).
  - `zenban/api.py`: thin REST layer under `/api`. The README documents the endpoints; keep it in sync.
- **Frontend**: vanilla HTML/CSS/JS in `zenban/static/`, served by Flask (`/` → `index.html`). No framework, no build step, native HTML5 drag & drop.
  - `css/zenban.css`: all styles, with the design tokens as CSS variables in `:root`.
  - Pages: `/` → `index.html` + `js/board.js`, `/backlog` → `backlog.html` + `js/backlog.js`, `/archive` → `archive.html` + `js/archive.js`. Each page duplicates the small static top bar.
  - Shared scripts, all exposed on `window.Zenban`, loaded in this order:
    - `js/common.js`: `api()`, `moveCard()`, `makeLoader()`, `startPolling()`, error banner, avatar, priority pill, inline SVG icons, date formatting.
    - `js/date-picker.js`: `datePicker()`, the small calendar for the due date (custom, so it stays in English; `<input type="date">` follows the browser's language).
    - `js/card-modal.js`: the `<dialog>` card form, plus `openCreateCard()` / `openEditCard()` (each page passes its own status and popup actions), `openViewCard()` (read-only, for archived cards) and `openConfirm()`, the custom confirmation popup.
    - `js/filters.js`: search (key or title, contains, case- and accent-insensitive), assignee and due date filters on every page, saved in `localStorage`. Filtering only hides items (`.is-filtered-out`), so drag & drop positions stay correct in the full list.
    - `js/dnd.js`: `enableDragAndDrop()`, generic over `[data-status]` containers holding a `[data-cards]` list, used for both board cards and backlog rows.
  - Insert user data with `textContent` only, never `innerHTML` (XSS).
  - Use **relative paths only** (`static/...`, `api/...`, `./`, `backlog`), never a leading `/`: the app is served under `/zenban/` behind a Caddy reverse proxy that strips the prefix. All pages stay at the same level for this to work. `tests/test_pages.py` checks it.
  - Fonts and icons are **self-hosted**, with no CDN, because the server runs on a LAN: Inter in `static/fonts/` with its OFL license, and icons as inline SVG. `tests/test_pages.py` checks that nothing is loaded from the internet.
- **Multi-user sync**: every page polls its data every 5 s with `Zenban.startPolling()`; last write wins.
  - Polling is skipped while a popup is open, a drag is in progress (`Zenban.isDragging()`) or the tab is hidden. It runs again as soon as the tab is visible.
  - Pages load through `Zenban.makeLoader()`. `load()` always re-renders (after the user's own actions). `load({ onlyIfChanged: true })` (polling) re-renders only if the server data changed, which keeps hover, scroll and keyboard focus.
  - Error banner: load errors stay until the server is reachable again; action errors (`showError`) hide after 10 s.
- **Deployment target**: Red Hat 9 server on a secured LAN with no login, Python 3.12 (keep the code compatible with it), behind Caddy at `http://<server>/zenban/`. Development happens on the user's Mac.
- **Tests**: `tests/`, using the Flask test client and a temporary DB. The `fake_clock` fixture makes timestamps strictly increasing.

## Domain rules (agreed with the user)

- One `card` table. A card has a single `status` (`backlog`, `todo`, `in_progress`, `done` or `archived`) and a 0-based `position` inside that status. Positions are always renumbered without gaps.
- Key `ZEN-<id>`: `id` is `AUTOINCREMENT` and never reused.
- Fields: `title` (required), `priority` `low|medium|high` (default `low`), `assignee` (free text, no user accounts), `due_date` (optional day `YYYY-MM-DD`, no time), `description` (large free text), `created_at`, `updated_at` (UTC ISO 8601).
- Schema changes on an existing table go in `db._migrate()` (e.g. `ALTER TABLE ... ADD COLUMN`), so a deployed `zenban.db` is upgraded at startup without losing cards.
- Due date on board cards, next to the priority: calendar icon normally; orange warning icon when fewer than 4 days are left (today included); red warning icon once the day has passed. Done and archived cards never show a warning. Compared with today in the viewer's time zone.
- `updated_at` changes when a field value really changes or when the status changes. It does **not** change when reordering within the same status.
- Create from the Board → `todo`. Create from the Backlog screen → `backlog`. New cards go to the end of their list.
- Moves are free between `todo`, `in_progress` and `done`. Any board card can go back to `backlog`. Backlog has a "Send to To Do" button.
- Archive from any status (the action lives in the edit popup). Archived cards are read-only: clicking one opens the card popup in view mode. Restore → `done`. Delete is only allowed for archived cards, with a custom HTML confirmation modal (never `window.confirm`).
- Backlog and Archive are **list views** (Jira-like). Backlog rows are reorderable by drag & drop.
- Every page has the same filters: a search box ("contains", on the key or the title), an assignee dropdown (Everyone, Unassigned, or a name already used) and a due date dropdown. They combine, and stay the same when switching pages.
  - Due date filter: Any, Overdue, Due today, Next 3 / 7 / 14 / 30 days (from today, **late cards included**), No due date, or "On a date…" (opens the calendar, today preselected).
  - "Overdue" (and the red warning) never applies to finished cards: Done and archived.
- Backlog and Archive lists have a "Due" column, with the same date chip as the board.

## UI / design (direction "B", chosen by the user)

Desktop only (latest Chrome/Firefox), no mobile.

- **Mockups**: https://claude.ai/artifact/HZoiy8BumeQgaLZMC4QWtc. Use the "B" artboards: Board, Backlog, Archive and the Edit card popup.
- **Board**: solid blue background `#2F5D8C`, dark translucent top bar (`rgba(0,0,0,0.22)`) with white text. The bar holds the logo and "Zenban" on the left, Board / Backlog / Archive tabs in the center and a white "+ Create" button on the right.
- **Columns and cards**: light grey columns `#EBEEF2` with radius 12px and a header showing the name and a count badge. Cards are white with radius 10px.
- **Card content**: the key, the title, a priority pill (Low grey `#55544D` on `#EFEEEA`, Medium `#9A5306` on `#FEF1DE`, High `#B42318` on `#FDECEA`), a description icon if there is one, and the assignee's initials avatar. The avatar's color is derived from the name; a dashed avatar means unassigned.
- **Lists**: white panel on the blue background, grey header row, rows 58px high.
- **Popups**: centered modal over a darkened and blurred backdrop.
- **Typography and icons**: font Inter, Lucide-style stroke icons, both self-hosted.
