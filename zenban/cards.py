"""Card business rules. Every function takes an open SQLite connection."""

import re
from datetime import date, datetime, timezone

from .db import transaction

KEY_PREFIX = "ZEN"
STATUSES = ("backlog", "todo", "in_progress", "done", "archived")
CREATE_STATUSES = ("todo", "backlog")
PRIORITIES = ("low", "medium", "high")
EDITABLE_FIELDS = ("title", "description", "priority", "assignee", "due_date")

MAX_TITLE = 200
MAX_ASSIGNEE = 100
MAX_DESCRIPTION = 20_000


class NotFound(Exception):
    pass


class ValidationError(Exception):
    pass


class Conflict(Exception):
    pass


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def _to_dict(row):
    return {
        "id": row["id"],
        "key": f"{KEY_PREFIX}-{row['id']}",
        "title": row["title"],
        "description": row["description"],
        "priority": row["priority"],
        "assignee": row["assignee"],
        "due_date": row["due_date"],
        "status": row["status"],
        "position": row["position"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


# --- validation -----------------------------------------------------------

def _text(data, field, max_len, *, required=False, strip=True):
    value = data.get(field, "")
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ValidationError(f"'{field}' must be a string")
    if strip:
        value = value.strip()
    if required and not value:
        raise ValidationError(f"'{field}' is required")
    if len(value) > max_len:
        raise ValidationError(f"'{field}' must be at most {max_len} characters")
    return value


def _priority(data):
    value = data.get("priority", "low")
    if value not in PRIORITIES:
        raise ValidationError(f"'priority' must be one of: {', '.join(PRIORITIES)}")
    return value


def _due_date(data):
    """Optional day as "YYYY-MM-DD"; null or "" means no due date."""
    value = data.get("due_date")
    if value is None or value == "":
        return None
    if isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        try:
            date.fromisoformat(value)
            return value
        except ValueError:
            pass
    raise ValidationError("'due_date' must be a date as YYYY-MM-DD, or null")


def _status(value, allowed=STATUSES):
    if value not in allowed:
        raise ValidationError(f"'status' must be one of: {', '.join(allowed)}")
    return value


def _clean_fields(data, fields):
    cleaners = {
        "title": lambda d: _text(d, "title", MAX_TITLE, required=True),
        "description": lambda d: _text(d, "description", MAX_DESCRIPTION, strip=False),
        "priority": _priority,
        "assignee": lambda d: _text(d, "assignee", MAX_ASSIGNEE),
        "due_date": _due_date,
    }
    return {f: cleaners[f](data) for f in fields}


def _reject_unknown(data, allowed):
    unknown = sorted(set(data) - set(allowed))
    if unknown:
        raise ValidationError(f"Unknown field(s): {', '.join(unknown)}")


# --- queries --------------------------------------------------------------

def _fetch(conn, card_id):
    row = conn.execute("SELECT * FROM card WHERE id = ?", (card_id,)).fetchone()
    if row is None:
        raise NotFound(f"Card {card_id} not found")
    return row


def _renumber(conn, status, ordered_ids=None):
    """Rewrite positions 0..n-1 for a status, optionally in a given order."""
    if ordered_ids is None:
        ordered_ids = [r["id"] for r in conn.execute(
            "SELECT id FROM card WHERE status = ? ORDER BY position, id", (status,))]
    conn.executemany("UPDATE card SET position = ? WHERE id = ?",
                     [(i, cid) for i, cid in enumerate(ordered_ids)])


def list_cards(conn, statuses=None):
    if statuses:
        for s in statuses:
            _status(s)
        marks = ",".join("?" * len(statuses))
        rows = conn.execute(
            f"SELECT * FROM card WHERE status IN ({marks}) ORDER BY status, position",
            list(statuses))
    else:
        rows = conn.execute("SELECT * FROM card ORDER BY status, position")
    return [_to_dict(r) for r in rows]


def get_card(conn, card_id):
    return _to_dict(_fetch(conn, card_id))


def create_card(conn, data):
    _reject_unknown(data, EDITABLE_FIELDS + ("status",))
    fields = _clean_fields(data, EDITABLE_FIELDS)
    status = _status(data.get("status", "todo"), CREATE_STATUSES)
    now = _now()
    with transaction(conn):
        position = conn.execute(
            "SELECT COALESCE(MAX(position) + 1, 0) FROM card WHERE status = ?",
            (status,)).fetchone()[0]
        cur = conn.execute(
            "INSERT INTO card (title, description, priority, assignee, due_date,"
            " status, position, created_at, updated_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (fields["title"], fields["description"], fields["priority"],
             fields["assignee"], fields["due_date"], status, position, now, now))
        card_id = cur.lastrowid
    return get_card(conn, card_id)


def update_card(conn, card_id, data):
    _reject_unknown(data, EDITABLE_FIELDS)
    if not data:
        raise ValidationError("Nothing to update")
    fields = _clean_fields(data, [f for f in EDITABLE_FIELDS if f in data])
    with transaction(conn):
        current = _fetch(conn, card_id)
        changed = {k: v for k, v in fields.items() if current[k] != v}
        if changed:
            sets = ", ".join(f"{k} = ?" for k in changed)
            conn.execute(f"UPDATE card SET {sets}, updated_at = ? WHERE id = ?",
                         [*changed.values(), _now(), card_id])
    return get_card(conn, card_id)


def move_card(conn, card_id, data):
    """Move a card to a status and/or position.

    Covers drag & drop, archive (-> archived), restore (-> done) and
    backlog <-> To Do. `position` is the 0-based index in the target list;
    omitted means "at the end". updated_at only changes with the status.
    """
    _reject_unknown(data, ("status", "position"))
    if "status" not in data:
        raise ValidationError("'status' is required")
    status = _status(data["status"])
    position = data.get("position")
    if position is not None and (
            isinstance(position, bool) or not isinstance(position, int) or position < 0):
        raise ValidationError("'position' must be a non-negative integer")

    with transaction(conn):
        current = _fetch(conn, card_id)
        others = [r["id"] for r in conn.execute(
            "SELECT id FROM card WHERE status = ? AND id <> ? ORDER BY position, id",
            (status, card_id))]
        index = len(others) if position is None else min(position, len(others))
        others.insert(index, card_id)

        if current["status"] != status:
            conn.execute("UPDATE card SET status = ?, updated_at = ? WHERE id = ?",
                         (status, _now(), card_id))
            _renumber(conn, current["status"])
        _renumber(conn, status, others)
    return get_card(conn, card_id)


def delete_card(conn, card_id):
    with transaction(conn):
        current = _fetch(conn, card_id)
        if current["status"] != "archived":
            raise Conflict("Only archived cards can be deleted")
        conn.execute("DELETE FROM card WHERE id = ?", (card_id,))
        _renumber(conn, "archived")
