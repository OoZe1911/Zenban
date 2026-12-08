"""REST API under /api."""

from flask import Blueprint, jsonify, request

from . import cards
from .db import get_db

bp = Blueprint("api", __name__, url_prefix="/api")


def _error(message, status):
    return jsonify(error=message), status


@bp.errorhandler(cards.ValidationError)
def _bad_request(exc):
    return _error(str(exc), 400)


@bp.errorhandler(cards.NotFound)
def _not_found(exc):
    return _error(str(exc), 404)


@bp.errorhandler(cards.Conflict)
def _conflict(exc):
    return _error(str(exc), 409)


def _json_body():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise cards.ValidationError("Request body must be a JSON object")
    return data


@bp.get("/cards")
def list_cards():
    """All cards, or only some statuses: /api/cards?status=todo&status=done"""
    statuses = request.args.getlist("status")
    return jsonify(cards.list_cards(get_db(), statuses))


@bp.post("/cards")
def create_card():
    return jsonify(cards.create_card(get_db(), _json_body())), 201


@bp.get("/cards/<int:card_id>")
def get_card(card_id):
    return jsonify(cards.get_card(get_db(), card_id))


@bp.patch("/cards/<int:card_id>")
def update_card(card_id):
    return jsonify(cards.update_card(get_db(), card_id, _json_body()))


@bp.post("/cards/<int:card_id>/move")
def move_card(card_id):
    return jsonify(cards.move_card(get_db(), card_id, _json_body()))


@bp.delete("/cards/<int:card_id>")
def delete_card(card_id):
    cards.delete_card(get_db(), card_id)
    return "", 204
