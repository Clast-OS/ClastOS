"""Manual depth alignment — persist a tie-point aligned curve.

Reads the reference and target curves at full resolution, resamples the
target onto the reference depth grid (extended to the mapped target extent)
through the user's tie points (``petrophysics.depth_align``), and writes the
result through the shared workflow curve-output writer so lineage, versioning,
dataset naming, and audit behave like every other computed curve.
"""
from __future__ import annotations

import logging
from typing import Any, Optional

import numpy as np

from petrophysics.depth_align import extend_warp_grid, prepare_anchors, warp_to_reference
from services.commit_helpers import get_commit_context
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
        row = conn.execute(
            "SELECT curve_id, curve_name, well_id, unit, measurement FROM curves WHERE curve_id = ?",
            [curve_id],
        ).fetchone()
        if row is not None:
            conn.execute("UPDATE curves SET is_active = TRUE WHERE curve_id = ?", [curve_id])
        else:
            raise FileNotFoundError(
                f"Curve {curve_id!r} was not found in the active project. "
                "Refresh the project browser and re-select the curves, then try again."
            )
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

    The output is resampled onto the reference depth grid, extended to the
    mapped target extent so a shift that pushes target data past either end of
    the reference range keeps the data instead of cutting it off.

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

    grid = extend_warp_grid(reference["depths"], target["depths"], prepared)
    warped = warp_to_reference(grid, target["depths"], target["values"], prepared)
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
            "depth": grid, "value": warped,
            "source_curve_id": target_curve_id,
        },
        {"curveName": curve_name},
        {
            "target": "new", "dataset_name": dataset_name, "on_conflict": on_conflict,
            "curve_type": "workflow", "processing_note": note,
        },
    )
    curve_out = result["curve_out"]
    # Also persist a depth reference curve in the new dataset. Apply the
    # tie-point warp to the reference depths (shifted), preserving the
    # original reference depths as {name}_orig.
    try:
        from services.commit_helpers import bulk_insert_curve_data
        from services.curve_family import resolve_family
        import uuid as _uuid
        _project_id, _user_id = get_commit_context(conn)
        # Identify the depth reference curve in the reference well (by
        # measurement containing "Depth", not by hardcoded mnemonic).
        _depth_row = conn.execute(
            "SELECT curve_name, unit FROM curves c JOIN datasets d ON d.dataset_id = c.dataset_id "
            "WHERE d.well_id = ? AND c.is_active = TRUE AND (LOWER(COALESCE(c.measurement,'')) LIKE '%depth%' "
            "OR UPPER(c.curve_name) IN ('MD','TVD','DEPT','DEPTH','TDEP')) "
            "ORDER BY c.date_loaded DESC LIMIT 1",
            [reference["well_id"]],
        ).fetchone()
        if _depth_row:
            _depth_name = _depth_row[0]
            _depth_unit = _depth_row[1] or reference["unit"]
        else:
            _depth_name = "MD"
            # project unit
            _ur = conn.execute("SELECT unit_system FROM projects WHERE project_id = ?", [_project_id]).fetchone()
            _depth_unit = "ft" if (_ur and _ur[0] and _ur[0].upper().startswith("F")) else "m"
        # shifted depths = warp(reference depths)
        _refs = np.asarray([a[0] for a in (prepared.tolist() if hasattr(prepared, 'tolist') else list(prepared))], dtype=float)
        _tgts = np.asarray([a[1] for a in (prepared.tolist() if hasattr(prepared, 'tolist') else list(prepared))], dtype=float)
        _order = np.argsort(_refs)
        _refs = _refs[_order]; _tgts = _tgts[_order]
        _depths_arr = np.asarray(grid, dtype=float)
        _shifted_depths = np.interp(_depths_arr, _refs, _tgts)
        _shifted_depths[_depths_arr < _refs[0]] = _depths_arr[_depths_arr < _refs[0]] + (_tgts[0]-_refs[0])
        _shifted_depths[_depths_arr > _refs[-1]] = _depths_arr[_depths_arr > _refs[-1]] + (_tgts[-1]-_refs[-1])
        # preserve original as _orig
        _orig_name = _depth_name + "_orig"
        _existing_orig = conn.execute(
            "SELECT 1 FROM curves WHERE dataset_id = ? AND UPPER(curve_name) = UPPER(?) AND is_active = TRUE",
            [_curve_meta(conn, curve_out["curve_id"])["dataset_id"], _orig_name],
        ).fetchone()
        if not _existing_orig:
            _oid = str(_uuid.uuid4())
            _od = np.asarray(reference["depths"], dtype=float)
            _ov = _od.copy()
            _of = np.where(np.isfinite(_ov), 0, 3).astype(int)
            conn.execute(
                "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
                "curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, "
                "mean_value, version_number, loaded_by, parent_curve_id, processing_note, "
                "family, valid_count, total_count) "
                "VALUES (?, ?, ?, ?, ?, 'workflow', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [
                    _oid, _curve_meta(conn, curve_out["curve_id"])["dataset_id"], reference["well_id"], _orig_name, _depth_name,
                    _depth_unit, _depth_unit, float(_od[0]), float(_od[-1]), int(_od.size),
                    float(np.nanmin(_ov)), float(np.nanmax(_ov)), float(np.nanmean(_ov)),
                    1, _user_id, None, f"Original depth reference preserved for {curve_name}",
                    resolve_family(conn, _orig_name), int(np.isfinite(_ov).sum()), int(_ov.size),
                ],
            )
            bulk_insert_curve_data(conn, _oid, _od, _ov, _of, _depth_unit)
        # shifted depth curve (new reference)
        _existing_shifted = conn.execute(
            "SELECT 1 FROM curves WHERE dataset_id = ? AND UPPER(curve_name) = UPPER(?) AND is_active = TRUE",
            [_curve_meta(conn, curve_out["curve_id"])["dataset_id"], _depth_name],
        ).fetchone()
        if not _existing_shifted:
            _sid = str(_uuid.uuid4())
            _sd = np.asarray(_shifted_depths, dtype=float)
            _sv = _sd.copy()
            _sf = np.where(np.isfinite(_sv), 0, 3).astype(int)
            conn.execute(
                "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
                "curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, "
                "mean_value, version_number, loaded_by, parent_curve_id, processing_note, "
                "family, valid_count, total_count) "
                "VALUES (?, ?, ?, ?, ?, 'workflow', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [
                    _sid, _curve_meta(conn, curve_out["curve_id"])["dataset_id"], reference["well_id"], _depth_name, _depth_name,
                    _depth_unit, _depth_unit, float(_sd[0]), float(_sd[-1]), int(_sd.size),
                    float(np.nanmin(_sv)), float(np.nanmax(_sv)), float(np.nanmean(_sv)),
                    1, _user_id, None, f"Shifted depth reference for {curve_name}",
                    resolve_family(conn, _depth_name), int(np.isfinite(_sv).sum()), int(_sv.size),
                ],
            )
            bulk_insert_curve_data(conn, _sid, _sd, _sv, _sf, _depth_unit)
    except Exception as exc:
        import traceback; traceback.print_exc()
        logger.warning("Depth align: failed to persist depth reference curve: %s", exc)

    summary = {
        "tie_points": int(len(prepared)),
        "matched_points": matched,
        "null_points": int(grid.size - matched),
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
