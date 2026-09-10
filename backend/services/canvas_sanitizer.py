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
    zone_datasets = {
        row[0]: {
            "name": row[1],
            "well_id": row[2],
            "well_name": row[3],
            "envelope_top_md": row[4],
            "envelope_base_md": row[5],
        }
        for row in conn.execute(
            "SELECT zd.id, zd.name, w.well_id, w.well_name, zd.envelope_top_md, "
            "zd.envelope_base_md FROM zone_datasets zd JOIN wells w ON w.well_id = "
            "zd.well_id WHERE w.project_id = ? AND w.is_active = TRUE",
            [project_id],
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
            track_type = track.get("trackType") if isinstance(track, dict) else None
            curves = track.get("curves", []) if isinstance(track, dict) else []
            if not isinstance(curves, list):
                curves = []
            preserve_user_node_output = _is_user_node_output_track(track)
            sanitized_curves = [
                curve for curve in curves
                if isinstance(curve, dict) and (
                    preserve_user_node_output
                    or (curve.get("curveId") in valid_curve_ids and curve.get("wellId") in valid_well_ids)
                )
            ]
            if sanitized_curves or track_type in {"depth", "zones"} or preserve_user_node_output:
                sanitized_track = dict(track)
                sanitized_track["curves"] = sanitized_curves
                if track_type == "zones":
                    dataset_id = sanitized_track.get("zoneDatasetId")
                    dataset = zone_datasets.get(dataset_id)
                    if dataset is not None:
                        sanitized_track["label"] = dataset["name"]
                        sanitized_track["zoneDatasetName"] = dataset["name"]
                        sanitized_track["zoneWellId"] = dataset["well_id"]
                        sanitized_track["zoneWellName"] = dataset["well_name"]
                        sanitized_track["zoneEnvelopeTopMd"] = dataset["envelope_top_md"]
                        sanitized_track["zoneEnvelopeBaseMd"] = dataset["envelope_base_md"]
                    else:
                        sanitized_track["zoneDatasetId"] = None
                        sanitized_track["zoneWellId"] = None
                        sanitized_track["zoneWellName"] = None
                sanitized_tracks.append(sanitized_track)
        sanitized_panel = dict(panel) if isinstance(panel, dict) else {}
        sanitized_panel["tracks"] = sanitized_tracks
        sanitized_panels.append(sanitized_panel)

    sanitized["panels"] = sanitized_panels
    return sanitized


def _is_user_node_output_track(track: Any) -> bool:
    if not isinstance(track, dict):
        return False
    meta = track.get("meta")
    return isinstance(meta, dict) and isinstance(meta.get("userNodeWellCanvasOutputBinding"), dict)
