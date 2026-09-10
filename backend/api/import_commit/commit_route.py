from __future__ import annotations

from typing import Any

from api.errors import server_error
from fastapi import APIRouter, HTTPException

from .models import ImportCommitRequest
from services.import_commit.commit_service import commit_import_response
from services.import_commit.slots import SLOT_TABLE

router = APIRouter()


@router.post("/import/commit")
def commit_import(req: ImportCommitRequest) -> dict[str, Any]:
    if req.dataset_type not in SLOT_TABLE:
        raise HTTPException(400, f"Unsupported import dataset_type: {req.dataset_type}")
    table, slots, extra_table = SLOT_TABLE[req.dataset_type]
    try:
        return commit_import_response(req, table, slots, extra_table)
    except HTTPException:
        raise
    except Exception as exc:
        raise server_error(exc) from exc
