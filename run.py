"""Development server: ./venv/bin/python run.py  (or ./start.sh to run it in the background)

Environment variables:
  ZENBAN_DB        SQLite file (default: zenban.db at the repo root)
  ZENBAN_HOST      listen address (default: 127.0.0.1)
  ZENBAN_PORT      listen port (default: 8000)
  ZENBAN_DEBUG     1 to enable Flask debug mode
  ZENBAN_LOG_FILE  write logs to this file instead of the terminal, rotated at
                   5 MB with 3 old files kept (zenban.log.1 to .3)
"""

import logging
import os
import re
from logging.handlers import RotatingFileHandler

from zenban import create_app

app = create_app()


class PlainFormatter(logging.Formatter):
    """Drop the terminal colors Werkzeug adds, unreadable in a file."""

    def format(self, record):
        return re.sub(r"\x1b\[[0-9;]*m", "", super().format(record))


def log_to_file(path):
    """Send all logs (requests and errors) to a size-limited, rotated file."""
    handler = RotatingFileHandler(path, maxBytes=5 * 1024 * 1024, backupCount=3,
                                  encoding="utf-8")
    handler.setFormatter(PlainFormatter("%(asctime)s %(levelname)s %(message)s"))
    root = logging.getLogger()
    root.addHandler(handler)
    root.setLevel(logging.INFO)


if __name__ == "__main__":
    if os.environ.get("ZENBAN_LOG_FILE"):
        log_to_file(os.environ["ZENBAN_LOG_FILE"])
    app.run(
        host=os.environ.get("ZENBAN_HOST", "127.0.0.1"),
        port=int(os.environ.get("ZENBAN_PORT", "8000")),
        debug=os.environ.get("ZENBAN_DEBUG") == "1",
    )
