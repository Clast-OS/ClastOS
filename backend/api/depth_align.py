"""Depth alignment routes — manual tie-point alignment save + assist."""
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from api.errors import server_error
from database.connection import get_db
from services.depth_align import save_depth_alignment
from services.depth_align_assist import (
    GUARD_SAMPLES_DEFAULT,
    MAX_CHUNKS_DEFAULT,
    MAX_POINTS_DEFAULT,
    VISION_CHUNK_UNITS_DEFAULT,
    VISION_MAX_POINTS_DEFAULT,
    suggest_anchors,
)

router = APIRouter(prefix="/depth-align", tags=["depth-align"])


class TiePointBody(BaseModel):
    ref_depth: float
    tgt_depth: float


class AlignmentOutputBody(BaseModel):
    curve_name: Optional[str] = None
    dataset_name: Optional[str] = None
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


class AssistIntervalBody(BaseModel):
    from_: float = Field(alias="from")
    to: float

    model_config = {"populate_by_name": True}


class AssistAlignmentBody(BaseModel):
    reference_curve_id: str
    target_curve_id: str
    anchors: list[TiePointBody] = Field(default_factory=list)
    profile_id: Optional[str] = None
    guard_samples: Optional[int] = Field(default=None, ge=1, le=10000)
    max_points: Optional[int] = Field(default=None, ge=20, le=2000)
    vision: Optional[bool] = False
    interval: Optional[AssistIntervalBody] = None
    chunk_units: Optional[float] = Field(default=None, gt=0, le=1000)
    max_chunks: Optional[int] = Field(default=None, ge=1, le=200)
    vision_max_points: Optional[int] = Field(default=None, ge=20, le=2000)
    max_tokens: Optional[int] = Field(default=None, ge=128, le=16384)


@router.post("/assist")
async def assist_alignment(body: AssistAlignmentBody) -> dict:
    try:
        with get_db.locked_connection() as conn:
            return await suggest_anchors(
                conn,
                str(body.reference_curve_id),
                str(body.target_curve_id),
                [a.model_dump() for a in body.anchors],
                profile_id=body.profile_id,
                guard_samples=body.guard_samples or GUARD_SAMPLES_DEFAULT,
                max_points=body.max_points or MAX_POINTS_DEFAULT,
                vision=bool(body.vision),
                interval=body.interval.model_dump(by_alias=True) if body.interval else None,
                chunk_units=body.chunk_units or VISION_CHUNK_UNITS_DEFAULT,
                max_chunks=body.max_chunks or MAX_CHUNKS_DEFAULT,
                vision_max_points=body.vision_max_points or VISION_MAX_POINTS_DEFAULT,
                max_tokens=body.max_tokens,
            )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc
