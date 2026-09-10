from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any

from database.connection import get_db
from database.display_defaults import get_display_defaults
from services.agent_canvas_lookup import find_canvas_curve, matching_curve_ids
from services.agent_canvas_mutation import (
    contains_curve,
    fallback_target,
    locate_reference,
    plotted_colors,
    well_from_target,
)
from services.canvas_sanitizer import sanitize_canvas_json


def add_curve_to_canvas(project_id: str, canvas_id: str | None, well_id: str | None, name: str | None, measurement: str | None, reference: str | None, reference_measurement: str | None, placement: str, dataset_name: str | None = None) -> dict[str, Any]:
    with get_db.locked_connection() as conn:
        row = _canvas_row(conn, project_id, canvas_id)
        canvas = json.loads(row[2])
        ref_ids = matching_curve_ids(conn, project_id, well_id, reference, reference_measurement, dataset_name)
        ref_hit = locate_reference(canvas, reference, ref_ids) if reference or ref_ids else None
        target_well = well_id or well_from_target(ref_hit, canvas)
        curve = find_canvas_curve(conn, project_id, target_well, name, measurement, dataset_name)
        if curve is None:
            raise ValueError("No matching curve was found in the active well.")
        if contains_curve(canvas, curve["curve_id"]):
            return _result(row, canvas, curve, "already_present")
        defaults = get_display_defaults(conn, curve["curve_name"], plotted_colors(canvas))
        curve_json = _curve_json(curve, defaults)
        panel, index, track = ref_hit or fallback_target(canvas)
        if placement == "same_track":
            track.setdefault("curves", []).append(curve_json)
        else:
            offset = 0 if placement == "left" else 1
            panel.setdefault("tracks", []).insert(index + offset, _track(curve_json, defaults))
        sanitized = sanitize_canvas_json(conn, project_id, canvas)
        stamp = datetime.now(timezone.utc)
        conn.execute(
            "UPDATE canvas_documents SET canvas_json = ?, updated_at = ? WHERE canvas_id = ? AND project_id = ?",
            [json.dumps(sanitized), stamp, row[0], project_id],
        )
        return _result(row, sanitized, curve, "added", stamp)


def _canvas_row(conn, project_id: str, canvas_id: str | None):
    if canvas_id:
        row = conn.execute("SELECT canvas_id,name,canvas_json FROM canvas_documents WHERE canvas_id=? AND project_id=? AND is_active=TRUE", [canvas_id, project_id]).fetchone()
    else:
        row = conn.execute("SELECT canvas_id,name,canvas_json FROM canvas_documents WHERE project_id=? AND is_active=TRUE ORDER BY updated_at DESC LIMIT 1", [project_id]).fetchone()
    if row is None:
        raise ValueError("No active canvas was found.")
    return row


def _curve_json(curve: dict[str, Any], defaults: dict[str, Any]) -> dict[str, Any]:
    return {
        "instanceId": str(uuid.uuid4()), "curveId": curve["curve_id"], "curveName": curve["curve_name"],
        "wellId": curve["well_id"], "wellName": curve["well_name"], "color": defaults["color_hex"],
        "lineWidth": 2, "opacity": 1, "scaleMin": defaults["scale_min"] or 0,
        "scaleMax": defaults["scale_max"] or 1, "scaleType": defaults["scale_type"],
        "scaleReversed": defaults["scale_reversed"], "visible": True,
        "displayName": defaults["display_name"], "unit": curve["unit"],
    }


def _track(curve: dict[str, Any], defaults: dict[str, Any]) -> dict[str, Any]:
    return {"trackId": str(uuid.uuid4()), "trackType": "curve", "width": int(defaults.get("track_width") or 3) * 60, "curves": [curve]}


def _result(row, canvas: dict[str, Any], curve: dict[str, Any], status: str, stamp: datetime | None = None) -> dict[str, Any]:
    return {"status": status, "canvas_id": row[0], "name": row[1], "canvas_json": canvas, "curve": curve, "updated_at": (stamp or datetime.now(timezone.utc)).isoformat()}
