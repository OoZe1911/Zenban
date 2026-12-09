"""Fill the Zenban database with fake cards, to try the interface with real volume.

Usage, from the repo root:
    ./venv/bin/python tools/seed_demo.py                  # 20 cards per status
    ./venv/bin/python tools/seed_demo.py --per-status 5

Adds cards to the database used by the server ($ZENBAN_DB, or zenban.db at the
repo root) in each status: backlog, todo, in_progress, done and archived.
About 4 cards in 10 get a due date around today.
Existing cards are kept. Run tools/reset_db.py first for a clean start at ZEN-1.
The output is the same on every run (fixed random seed). The server can stay running.
"""

import argparse
import os
import random
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from zenban import DEFAULT_DATABASE, cards  # noqa: E402
from zenban.db import connect, init_db, transaction  # noqa: E402

STATUSES = ("backlog", "todo", "in_progress", "done", "archived")

VERBS = ["Fix", "Add", "Update", "Review", "Document", "Refactor", "Test",
         "Investigate", "Design", "Clean up", "Speed up", "Automate"]
SUBJECTS = [
    "the login page", "the invoice export", "the weekly report", "the search filters",
    "the user settings screen", "the CSV import", "the email notifications",
    "the backup script", "the dashboard charts", "the onboarding guide",
    "the API rate limits", "the release checklist", "the error messages",
    "the printing layout", "the customer list", "the monthly statistics",
    "the password reset flow", "the PDF generation", "the server monitoring",
    "the archive cleanup job",
]
LONG_SUFFIXES = [
    " so that it also works when the network is slow or the server is restarting",
    " before the next release, as asked during the last team meeting",
]
DESCRIPTIONS = [
    "Seen by two people this week.\nSteps to reproduce are in the shared folder.",
    "Keep it simple: no new dependency.",
    "Check with the team before starting.\n- What exists today\n- What we really need\n- Who can test it",
    "Low risk, can be done in an afternoon.",
    "Follow-up of a previous card. Compare with what we did last month.",
    "Needs a quick look at the logs first.",
]
PEOPLE = ["Alice Martin", "Bruno Klein", "Chloé Laurent", "David Moreau"]


def fake_cards(rng, count):
    """Yield `count` distinct card payloads."""
    pairs = [(v, s) for v in VERBS for s in SUBJECTS]
    rng.shuffle(pairs)
    for verb, subject in pairs[:count]:
        title = f"{verb} {subject}"
        if rng.random() < 0.08:
            title += rng.choice(LONG_SUFFIXES)
        yield {
            "title": title,
            "priority": rng.choices(["low", "medium", "high"], weights=[5, 3, 2])[0],
            "assignee": "" if rng.random() < 0.2 else rng.choice(PEOPLE),
            "description": rng.choice(DESCRIPTIONS) if rng.random() < 0.5 else "",
        }


def iso(moment):
    return moment.isoformat(timespec="seconds").replace("+00:00", "Z")


def main():
    parser = argparse.ArgumentParser(description="Fill the Zenban database with fake cards.")
    parser.add_argument("--per-status", type=int, default=20, metavar="N",
                        help="cards to create in each status (default: 20)")
    args = parser.parse_args()
    if not 1 <= args.per_status <= 200:
        parser.error("--per-status must be between 1 and 200")

    path = Path(os.environ.get("ZENBAN_DB", DEFAULT_DATABASE))
    init_db(path)   # creates the database if needed, like the server does
    rng = random.Random(1911)
    now = datetime.now(timezone.utc).replace(microsecond=0)
    payloads = list(fake_cards(rng, args.per_status * len(STATUSES)))

    conn = connect(path)
    try:
        for index, status in enumerate(STATUSES):
            batch = payloads[index * args.per_status:(index + 1) * args.per_status]
            for data in batch:
                create_status = "backlog" if status == "backlog" else "todo"
                card = cards.create_card(conn, {**data, "status": create_status})
                if status not in ("backlog", "todo"):
                    cards.move_card(conn, card["id"], {"status": status})
                # Spread the dates over the last two months, so lists and the
                # Archive order look like real life (dates aren't editable in the app).
                created = now - timedelta(days=rng.randint(10, 60), minutes=rng.randint(0, 600))
                updated = created + timedelta(days=rng.randint(0, 9), minutes=rng.randint(0, 600))
                # About 4 cards in 10 get a due date, from a week ago to 3 weeks
                # ahead, so the board shows normal, "soon" and overdue dates.
                due = None
                if rng.random() < 0.4:
                    due = (now + timedelta(days=rng.randint(-7, 21))).date().isoformat()
                with transaction(conn):
                    conn.execute(
                        "UPDATE card SET created_at = ?, updated_at = ?, due_date = ? WHERE id = ?",
                        (iso(created), iso(min(updated, now)), due, card["id"]))
        counts = dict(conn.execute("SELECT status, COUNT(*) FROM card GROUP BY status"))
    finally:
        conn.close()

    print(f"Added {args.per_status * len(STATUSES)} cards to {path}.")
    print("Cards per status now: " + ", ".join(f"{s} {counts.get(s, 0)}" for s in STATUSES))
    return 0


if __name__ == "__main__":
    sys.exit(main())
