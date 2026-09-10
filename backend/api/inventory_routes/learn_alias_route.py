from __future__ import annotations

from typing import Any

from api.errors import server_error
from fastapi import APIRouter, HTTPException

from services.measurement_resolver import learn_alias
from .db import run_locked_db
from .models import LearnAliasRequest

router = APIRouter()


def _learn_alias(conn: Any, req: LearnAliasRequest) -> dict[str, Any]:
    return learn_alias(conn, req.raw_name, req.measurement, dataset_type=req.dataset_type, lab_vendor=req.lab_vendor, added_by=req.added_by)


@router.post("/resolve/learn")
def post_learn_alias(req: LearnAliasRequest) -> dict[str, Any]:
    try:
        return run_locked_db(_learn_alias, req)
    except Exception as exc:
        raise server_error(exc) from exc
