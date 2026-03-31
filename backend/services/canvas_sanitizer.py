"""Canvas JSON sanitization — removes orphaned curves/wells."""
from __future__ import annotations
from copy import deepcopy
from typing import Any, Dict, List


def sanitize_canvas_json(conn, project_id: str, canvas_json: Dict[str, Any]) -> Dict[str, Any]:
    """Remove curves/wells that no longer exist from canvas_json."""
    valid_curve_ids = {
        row[0] for row in conn.execute(
            "SELECT c.curve_id FROM curves c JOIN datasets d ON d.dataset_id = c.dataset_id JOIN wells w ON w.well_id = d.well_id WHERE w.project_id = ? AND w.is_active = TRUE AND d.is_active = TRUE AND c.is_active = TRUE", [project_id],
        ).fetchall()
    }
    valid_well_ids = {
        row[0] for row in conn.execute("SELECT well_id FROM wells WHERE project_id = ? AND is_active = TRUE", [project_id],
        ).fetchall()
    }

    sanitized = deepcopy(canvas_json)
    panels = sanitized.get("panels", [])
    if not isinstance(panels, list):
        sanitized["panels"] = []
        return sanitized

    sanitized_panels: List[Dict[str, Any]] = []
    for panel in panels:
        tracks = panel.get("tracks", []) if isinstance(panel, dict) else []
        if not isinstance(tracks, list):
            tracks = []
        sanitized_tracks: List[Dict[str, Any]] = []
        for track in tracks:
            curves = track.get("curves", []) if isinstance(track, dict) else []
            if not isinstance(curves, list):
                curves = []
            sanitized_curves = [
                curve for curve in curves
                if isinstance(curve, dict) and curve.get("curveId") in valid_curve_ids and curve.get("wellId") in valid_well_ids
            ]
            if sanitized_curves:
                sanitized_track = dict(track)
                sanitized_track["curves"] = sanitized_curves
                sanitized_tracks.append(sanitized_track)
        sanitized_panel = dict(panel) if isinstance(panel, dict) else {}
        sanitized_panel["tracks"] = sanitized_tracks
        sanitized_panels.append(sanitized_panel)

    sanitized["panels"] = sanitized_panels
    return sanitized
