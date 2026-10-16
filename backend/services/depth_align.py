"""Manual depth alignment — persist a tie-point aligned curve.

Reads the reference and target curves at full resolution, resamples the
target onto the reference depth grid through the user's tie points
(``petrophysics.depth_align``), and writes the result through the shared
workflow curve-output writer so lineage, versioning, dataset naming, and
audit behave like every other computed curve.
"""
from __future__ import annotations

import logging
from typing import Any, Optional

import numpy as np

from petrophysics.depth_align import prepare_anchors, warp_to_reference
from services.workflow_curve_output import save_curve_output

logger = logging.getLogger(__name__)

DEFAULT_OUTPUT_DATASET = "Aligned Logs"


def load_curve_series(conn, curve_id: str) -> dict[str, Any]:
    """Load one active curve together with its full-resolution series."""
    row = conn.execute(
        "SELECT curve_id, curve_name, well_id, unit, measurement FROM curves "
        "WHERE curve_id = ? AND is_active = TRUE",
        [curve_id],
    ).fetchone()
    if row is None:
        raise FileNotFoundError(f"Curve {curve_id!r} was not found in the active project.")
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [curve_id],
    ).fetchall()
    depths = np.asarray([float(r[0]) for r in rows], dtype=float)
    values = np.asarray(
        [np.nan if (int(r[2]) == 3 or r[1] is None) else float(r[1]) for r in rows], dtype=float,
    )
    return {
        "curve_id": row[0], "curve_name": row[1], "well_id": row[2],
        "unit": row[3], "measurement": row[4],
        "depths": depths, "values": values,
    }


def save_depth_alignment(
    conn,
    reference_curve_id: str,
    target_curve_id: str,
    anchors: list[dict[str, float]],
    output: Optional[dict[str, Any]] = None,
) -> dict[str, Any]:
    """Warp ``target`` onto ``reference`` through ``anchors`` and save the result.

    Raises ``FileNotFoundError`` for unknown curves and ``ValueError`` with a
    plain-English message for invalid tie points or non-overlapping data.
    """
    output = output or {}
    reference = load_curve_series(conn, reference_curve_id)
    target = load_curve_series(conn, target_curve_id)
    if reference["well_id"] != target["well_id"]:
        raise ValueError("Reference and target curves must belong to the same well.")
    try:
        pairs = [(float(a["ref_depth"]), float(a["tgt_depth"])) for a in anchors]
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError("Each tie point needs numeric ref_depth and tgt_depth.") from exc
    prepared = prepare_anchors(pairs)
    if reference["depths"].size == 0 or target["depths"].size < 2:
        raise ValueError("Both curves need at least two samples before they can be aligned.")

    warped = warp_to_reference(reference["depths"], target["depths"], target["values"], prepared)
    matched = int(np.isfinite(warped).sum())
    if matched == 0:
        raise ValueError(
            "The tie points map the reference depth range outside the target curve data. "
            "Move the tie points so the curves overlap, then save again."
        )

    curve_name = str(output.get("curve_name") or "").strip() or f'{target["curve_name"]}_ALIGNED'
    dataset_name = str(output.get("dataset_name") or "").strip() or DEFAULT_OUTPUT_DATASET
    on_conflict = "version" if output.get("on_conflict") == "version" else "overwrite"
    shifts = np.abs(prepared[:, 1] - prepared[:, 0])
    note = (
        f"Manual depth alignment: {target['curve_name']} aligned to {reference['curve_name']}, "
        f"{len(prepared)} tie point(s), mean |shift| {float(np.mean(shifts)):.3f}, "
        f"max |shift| {float(np.max(shifts)):.3f}"
    )
    result = save_curve_output(
        conn,
        {
            "well_id": reference["well_id"], "unit": target["unit"],
            "measurement": target["measurement"],
            "depth": reference["depths"], "value": warped,
            "source_curve_id": target_curve_id,
        },
        {"curveName": curve_name},
        {
            "target": "new", "dataset_name": dataset_name, "on_conflict": on_conflict,
            "curve_type": "workflow", "processing_note": note,
        },
    )
    curve_out = result["curve_out"]
    summary = {
        "tie_points": int(len(prepared)),
        "matched_points": matched,
        "null_points": int(reference["depths"].size - matched),
        "mean_abs_shift": float(np.mean(shifts)),
        "max_abs_shift": float(np.max(shifts)),
    }
    curve_meta = _curve_meta(conn, curve_out["curve_id"])
    _audit(conn, curve_out["curve_id"], curve_out["curve_name"], note, {
        "reference_curve_id": reference_curve_id,
        "target_curve_id": target_curve_id,
        "tie_points": [{"ref_depth": float(a), "tgt_depth": float(b)} for a, b in prepared],
        "dataset_name": dataset_name,
        "summary": summary,
    })
    return {"curve": curve_meta, "summary": summary}


def _curve_meta(conn, curve_id: str) -> dict[str, Any]:
    row = conn.execute(
        "SELECT c.curve_id, c.curve_name, c.unit, c.point_count, c.depth_from, c.depth_to, "
        "c.version_number, d.dataset_id, d.dataset_name "
        "FROM curves c JOIN datasets d ON d.dataset_id = c.dataset_id WHERE c.curve_id = ?",
        [curve_id],
    ).fetchone()
    return {
        "curve_id": row[0], "curve_name": row[1], "unit": row[2], "point_count": int(row[3]),
        "depth_from": float(row[4]), "depth_to": float(row[5]), "version_number": int(row[6]),
        "dataset_id": row[7], "dataset_name": row[8],
    }


def _audit(conn, curve_id: str, curve_name: str, description: str, parameters: dict) -> None:
    """Best-effort audit — must never break the save it records."""
    try:
        from database.audit import log_action
        from database.project_service import get_current_user
        user = get_current_user(conn)
        if not user:
            return
        log_action(
            conn, user_id=user[0], username=user[1], action_type="depth_align",
            object_type="curve", object_id=curve_id, object_name=curve_name,
            description=description, parameters=parameters,
        )
    except Exception as exc:
        logger.warning("Depth align audit log failed for %s: %s", curve_name, exc)
