from __future__ import annotations

from typing import Any

from api.errors import server_error
from fastapi import APIRouter, HTTPException

from services.measurement_resolver import resolve_columns
from .db import run_locked_db
from .models import ResolveColumnsRequest

router = APIRouter()


def _resolve_columns(conn: Any, req: ResolveColumnsRequest) -> dict[str, Any]:
    return {
        "dataset_type": req.dataset_type,
        "lab_vendor": req.lab_vendor,
        "results": resolve_columns(conn, req.columns, dataset_type=req.dataset_type, lab_vendor=req.lab_vendor),
    }


@router.post("/resolve/columns")
def post_resolve_columns(req: ResolveColumnsRequest) -> dict[str, Any]:
    try:
        return run_locked_db(_resolve_columns, req)
    except Exception as exc:
        raise server_error(exc) from exc
