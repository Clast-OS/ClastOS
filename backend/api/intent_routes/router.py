"""HTTP surface for inventory intents.

Read paths (`GET /intents`, `/intents/{id}/preview`) are safe to call on every
keystroke in the Inventory tab. The only mutating routes are `POST /intents`
(saves a JSON document into the project folder) and `POST /intents/active`
(records the project's chosen intent). Neither writes project data — the
contract's whole point is that scope is declared separately from execution.
"""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query

from api.errors import server_error
from database.connection import get_db
from services.intents import (
    activate_intent,
    active_intent_summary,
    get_intent,
    intent_summaries,
    list_invalid_intents,
    parse_intent,
    preview_intent,
    save_intent,
    vocabulary,
)

router = APIRouter(prefix="/intents", tags=["intents"])


def _with_conn(fn, **kwargs):
    """Run a service against the project connection, passing keyword options.

    ``api.inventory_routes.db.run_locked_db`` is positional-only, and widening
    it for one caller would change shared behaviour for every inventory route.
    """
    with get_db.locked_connection():
        return fn(get_db.get_connection(), **kwargs)


@router.get("")
def list_intents_route() -> dict[str, Any]:
    try:
        return {
            "intents": intent_summaries(),
            "active": active_intent_summary(),
            "unreadable": list_invalid_intents(),
        }
    except Exception as exc:
        raise server_error(exc) from exc


@router.get("/vocabulary")
def vocabulary_route(source_id: str | None = Query(default=None)) -> dict[str, Any]:
    try:
        return _with_conn(vocabulary, source_id=source_id)
    except Exception as exc:
        raise server_error(exc) from exc


@router.get("/{intent_id}")
def get_intent_route(intent_id: str) -> dict[str, Any]:
    try:
        row = get_intent(intent_id)
        if row is None:
            raise HTTPException(
                status_code=404,
                detail=f"Inventory intent {intent_id!r} was not found.",
            )
        return {
            "id": row["id"],
            "name": row["name"],
            "scope": row["scope"],
            "path": row["path"],
            "spec": row["spec"].model_dump(mode="json"),
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise server_error(exc) from exc


@router.post("/{intent_id}/preview")
def preview_intent_route(
    intent_id: str, source_id: str | None = Query(default=None)
) -> dict[str, Any]:
    try:
        return _with_conn(preview_intent, intent_id=intent_id, source_id=source_id)
    except Exception as exc:
        raise server_error(exc) from exc


@router.post("")
def save_intent_route(spec: dict[str, Any]) -> dict[str, Any]:
    try:
        return save_intent(parse_intent(spec))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc


@router.post("/active")
def activate_intent_route(body: dict[str, Any] | None = None) -> dict[str, Any]:
    payload = body or {}
    intent_id = payload.get("intent_id")
    try:
        return activate_intent(intent_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc

