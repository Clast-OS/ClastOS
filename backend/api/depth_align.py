"""Depth alignment routes — manual tie-point alignment save."""
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from api.errors import server_error
from database.connection import get_db
from services.depth_align import save_depth_alignment

router = APIRouter(prefix="/depth-align", tags=["depth-align"])


class TiePointBody(BaseModel):
    ref_depth: float
    tgt_depth: float


class AlignmentOutputBody(BaseModel):
    curve_name: Optional[str] = None
    dataset_name: Optional[str] = None
    # "overwrite" (default) replaces the previous active alignment of the same
    # name and keeps the version chain; "version" always creates a new name.
    on_conflict: Optional[str] = None


class SaveAlignmentBody(BaseModel):
    reference_curve_id: str
    target_curve_id: str
    anchors: list[TiePointBody] = Field(min_length=1)
    output: Optional[AlignmentOutputBody] = None


@router.post("/save")
def save_alignment(body: SaveAlignmentBody) -> dict:
    try:
        with get_db.locked_connection() as conn:
            return save_depth_alignment(
                conn,
                str(body.reference_curve_id),
                str(body.target_curve_id),
                [anchor.model_dump() for anchor in body.anchors],
                body.output.model_dump() if body.output else None,
            )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc
