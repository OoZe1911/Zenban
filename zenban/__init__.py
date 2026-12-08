"""Zenban: a deliberately simple kanban board."""

import os
from pathlib import Path

from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException

from . import api, db

DEFAULT_DATABASE = Path(__file__).resolve().parent.parent / "zenban.db"


def create_app(test_config=None):
    app = Flask(__name__)
    app.config.from_mapping(
        DATABASE=os.environ.get("ZENBAN_DB", str(DEFAULT_DATABASE)),
    )
    if test_config:
        app.config.update(test_config)

    db.init_app(app)
    app.register_blueprint(api.bp)

    @app.get("/")
    def board():
        return app.send_static_file("index.html")

    @app.get("/backlog")
    def backlog():
        return app.send_static_file("backlog.html")

    @app.get("/archive")
    def archive():
        return app.send_static_file("archive.html")

    @app.errorhandler(HTTPException)
    def _http_error(exc):
        # JSON errors for the API (unknown route, wrong method...), HTML elsewhere.
        if request.path.startswith("/api/"):
            return jsonify(error=exc.description), exc.code
        return exc

    return app
