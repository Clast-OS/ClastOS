"""Canvases API — thin routes only."""
from __future__ import annotations

from typing import Any, Dict, List, Optional
from uuid import UUID

from api.errors import server_error
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from services.canvas_service import (
    get_canvases_for_project,
    get_canvas_by_id,
    create_canvas_record,
    update_canvas_record,
    delete_canvas_record,
)
from services.service_errors import ActiveProjectRequiredError, CanvasNotFoundError

router = APIRouter(prefix="/canvases", tags=["canvases"])
# Legacy aliases for the pre-prefix URL space (e.g. GET /canvases).
# The renderer still calls these; new clients should use the prefixed routes.
# Hidden from OpenAPI; remove once the frontend migrates.
legacy_router = APIRouter(include_in_schema=False)


class CanvasDocumentRequest(BaseModel):
    canvas_id: UUID
    name: str
    canvas_json: Dict[str, Any]


class CanvasDocumentUpdateRequest(BaseModel):
    name: str
    canvas_json: Dict[str, Any]


class CanvasDocumentResponse(BaseModel):
    canvas_id: str
    project_id: str
    name: str
    canvas_json: Dict[str, Any]
    created_at: Optional[str]
    updated_at: Optional[str]


@router.get("", response_model=List[CanvasDocumentResponse])
@legacy_router.get("/canvases", response_model=List[CanvasDocumentResponse])
def get_canvases() -> List[CanvasDocumentResponse]:
    try:
        return [CanvasDocumentResponse(**c) for c in get_canvases_for_project()]
    except Exception as exc:
        raise _canvas_error(exc) from exc


@router.get("/{canvas_id}", response_model=CanvasDocumentResponse)
@legacy_router.get("/canvases/{canvas_id}", response_model=CanvasDocumentResponse)
def get_canvas(canvas_id: UUID) -> CanvasDocumentResponse:
    try:
        return CanvasDocumentResponse(**get_canvas_by_id(str(canvas_id)))
    except Exception as exc:
        raise _canvas_error(exc) from exc


@router.post("", response_model=CanvasDocumentResponse)
@legacy_router.post("/canvases", response_model=CanvasDocumentResponse)
def create_canvas(request: CanvasDocumentRequest) -> CanvasDocumentResponse:
    try:
        return CanvasDocumentResponse(**create_canvas_record(str(request.canvas_id), request.name, request.canvas_json))
    except Exception as exc:
        raise _canvas_error(exc) from exc


@router.put("/{canvas_id}", response_model=CanvasDocumentResponse)
@legacy_router.put("/canvases/{canvas_id}", response_model=CanvasDocumentResponse)
def update_canvas(canvas_id: UUID, request: CanvasDocumentUpdateRequest) -> CanvasDocumentResponse:
    try:
        return CanvasDocumentResponse(**update_canvas_record(str(canvas_id), request.name, request.canvas_json))
    except Exception as exc:
        raise _canvas_error(exc) from exc


@router.delete("/{canvas_id}")
@legacy_router.delete("/canvases/{canvas_id}")
def delete_canvas(canvas_id: UUID) -> Dict[str, str]:
    try:
        return {"status": "success", "canvas_id": delete_canvas_record(str(canvas_id))}
    except Exception as exc:
        raise _canvas_error(exc) from exc


def _canvas_error(exc: Exception) -> HTTPException:
    if isinstance(exc, ActiveProjectRequiredError):
        return HTTPException(status_code=400, detail=str(exc))
    if isinstance(exc, CanvasNotFoundError):
        return HTTPException(status_code=404, detail=str(exc))
    return server_error(exc)
