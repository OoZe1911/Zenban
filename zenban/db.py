"""SQLite access: one connection per request, schema created at startup."""

import sqlite3
from contextlib import contextmanager

from flask import current_app, g

SCHEMA = """
CREATE TABLE IF NOT EXISTS card (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,  -- shown as ZEN-<id>, never reused
    title       TEXT    NOT NULL,
    description TEXT    NOT NULL DEFAULT '',
    priority    TEXT    NOT NULL DEFAULT 'low'
                CHECK (priority IN ('low', 'medium', 'high')),
    assignee    TEXT    NOT NULL DEFAULT '',
    due_date    TEXT,                               -- optional, YYYY-MM-DD (a day, no time)
    status      TEXT    NOT NULL
                CHECK (status IN ('backlog', 'todo', 'in_progress', 'done', 'archived')),
    position    INTEGER NOT NULL,                   -- order inside its status, 0-based
    created_at  TEXT    NOT NULL,                   -- ISO 8601, UTC
    updated_at  TEXT    NOT NULL                    -- ISO 8601, UTC
);
CREATE INDEX IF NOT EXISTS idx_card_status_position ON card (status, position);
"""


def connect(path):
    # isolation_level=None: autocommit, transactions are opened explicitly
    # with BEGIN IMMEDIATE (see transaction()) so concurrent writers queue up.
    conn = sqlite3.connect(path, timeout=10, isolation_level=None)
    conn.row_factory = sqlite3.Row
    return conn


def get_db():
    if "db" not in g:
        g.db = connect(current_app.config["DATABASE"])
    return g.db


def close_db(_exc=None):
    conn = g.pop("db", None)
    if conn is not None:
        conn.close()


@contextmanager
def transaction(conn):
    conn.execute("BEGIN IMMEDIATE")
    try:
        yield
    except BaseException:
        conn.execute("ROLLBACK")
        raise
    conn.execute("COMMIT")


def _migrate(conn):
    """Bring a database created by an older Zenban up to date. Safe to rerun."""
    columns = {row["name"] for row in conn.execute("PRAGMA table_info(card)")}
    if "due_date" not in columns:   # added after the first release
        conn.execute("ALTER TABLE card ADD COLUMN due_date TEXT")


def init_db(path):
    conn = connect(path)
    try:
        # WAL lets the polling readers work while someone is writing.
        conn.execute("PRAGMA journal_mode=WAL")
        conn.executescript(SCHEMA)
        _migrate(conn)
    finally:
        conn.close()


def init_app(app):
    init_db(app.config["DATABASE"])
    app.teardown_appcontext(close_db)
