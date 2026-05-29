from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException

from .models import FingerprintLookupRequest
from services.import_commit.lookup_service import lookup_fingerprint_response

router = APIRouter()


@router.post("/import/fingerprint")
def lookup_fingerprint(req: FingerprintLookupRequest) -> dict[str, Any]:
    try:
        return lookup_fingerprint_response(req.columns)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
