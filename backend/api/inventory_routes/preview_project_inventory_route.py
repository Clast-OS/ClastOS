from __future__ import annotations

from typing import Any

from api.errors import server_error
from fastapi import APIRouter, HTTPException

from services.preview_project_inventory import preview_project_inventory
from .db import run_locked_db
from .models import InventoryPreviewRequest

router = APIRouter()


@router.post("/project/inventory/preview")
def preview_project_inventory_route(req: InventoryPreviewRequest) -> dict[str, Any]:
    try:
        return run_locked_db(preview_project_inventory, req)
    except Exception as exc:
        raise server_error(exc) from exc
