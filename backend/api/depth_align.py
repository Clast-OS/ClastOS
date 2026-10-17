"""Depth alignment routes — manual tie-point alignment save + anchor review."""
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from api.errors import server_error
from database.connection import get_db
from services.depth_align import load_curve_series, save_depth_alignment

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


class ReviewAlignmentBody(BaseModel):
    reference_curve_id: str
    target_curve_id: str
    anchors: list[TiePointBody] = Field(default_factory=list)
    vlm_enabled: bool = False
    window_size: Optional[float] = None
    max_iterations: Optional[int] = None


@router.post("/review")
def review_alignment(body: ReviewAlignmentBody) -> dict:
    try:
        from anchor_review.config import ReviewConfig
        from anchor_review.pipeline import review as run_review

        with get_db.locked_connection() as conn:
            ref = load_curve_series(conn, str(body.reference_curve_id))
            tgt = load_curve_series(conn, str(body.target_curve_id))
            anchors = [a.model_dump() for a in body.anchors]
            norm_anchors = [{"id": f"a{i}", "refDepth": a["ref_depth"],
                             "tgtDepth": a["tgt_depth"]} for i, a in enumerate(anchors)]
            cfg_kwargs = {}
            if body.vlm_enabled:
                cfg_kwargs["vlm_enabled"] = True
            if body.window_size is not None:
                cfg_kwargs["window_size"] = body.window_size
            if body.max_iterations is not None:
                cfg_kwargs["max_iterations"] = body.max_iterations
            cfg = ReviewConfig(**cfg_kwargs)
            suggestions = run_review(
                ref["depths"].tolist(), ref["values"].tolist(),
                tgt["depths"].tolist(), tgt["values"].tolist(),
                norm_anchors, cfg,
            )
            return {
                "suggestions": [
                    {
                        "action": s.action,
                        "anchor_id": s.anchor_id,
                        "depth_ref": s.depth_ref,
                        "depth_target": s.depth_target,
                        "score_before": s.score_before,
                        "score_after": s.score_after,
                        "confidence": s.confidence,
                        "rationale": s.rationale,
                        "source": s.source,
                    }
                    for s in suggestions
                ],
            }
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc
