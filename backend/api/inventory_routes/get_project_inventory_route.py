from __future__ import annotations

from typing import Any

from api.errors import server_error
from fastapi import APIRouter, HTTPException

from services.get_project_inventory import get_project_inventory
from .db import run_locked_db

router = APIRouter()


@router.get("/project/inventory")
def get_project_inventory_route() -> dict[str, Any]:
    try:
        return run_locked_db(get_project_inventory)
    except Exception as exc:
        raise server_error(exc) from exc
