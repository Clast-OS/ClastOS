from __future__ import annotations

from typing import Any

from api.errors import server_error
from fastapi import APIRouter, HTTPException

from .models import ImportCommitRequest
from services.import_commit.validate_service import validate_import_response

router = APIRouter()


@router.post("/import/validate")
def validate_import(req: ImportCommitRequest) -> dict[str, Any]:
    try:
        return validate_import_response(req)
    except Exception as exc:
        raise server_error(exc) from exc
