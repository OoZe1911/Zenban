"""Delete every card from the Zenban database (handy while testing).

Usage, from the repo root:
    ./venv/bin/python tools/reset_db.py          # asks for confirmation
    ./venv/bin/python tools/reset_db.py --yes    # no question asked

Uses the same database as the server: $ZENBAN_DB, or zenban.db at the repo root.
Keys restart at ZEN-1 afterwards. The server can stay running.
"""

import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from zenban import DEFAULT_DATABASE  # noqa: E402
from zenban.db import connect, transaction  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description="Delete every card from the Zenban database.")
    parser.add_argument("--yes", action="store_true", help="don't ask for confirmation")
    args = parser.parse_args()

    path = Path(os.environ.get("ZENBAN_DB", DEFAULT_DATABASE))
    if not path.exists():
        print(f"No database at {path}: nothing to do.")
        return 0

    conn = connect(path)
    try:
        count = conn.execute("SELECT COUNT(*) FROM card").fetchone()[0]
        if count == 0:
            print(f"{path} is already empty.")
            return 0
        if not args.yes:
            answer = input(f"Delete all {count} card(s) from {path}? This cannot be undone. [y/N] ")
            if answer.strip().lower() not in ("y", "yes"):
                print("Cancelled.")
                return 1
        with transaction(conn):
            conn.execute("DELETE FROM card")
            # Restart the ZEN-<id> numbering at 1.
            conn.execute("DELETE FROM sqlite_sequence WHERE name = 'card'")
    finally:
        conn.close()

    print(f"Deleted {count} card(s). Next card will be ZEN-1.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
