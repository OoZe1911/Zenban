"""Development server: ./venv/bin/python run.py

Environment variables:
  ZENBAN_DB     SQLite file (default: zenban.db at the repo root)
  ZENBAN_HOST   listen address (default: 127.0.0.1)
  ZENBAN_PORT   listen port (default: 8000)
  ZENBAN_DEBUG  1 to enable Flask debug mode
"""

import os

from zenban import create_app

app = create_app()

if __name__ == "__main__":
    app.run(
        host=os.environ.get("ZENBAN_HOST", "127.0.0.1"),
        port=int(os.environ.get("ZENBAN_PORT", "8000")),
        debug=os.environ.get("ZENBAN_DEBUG") == "1",
    )
