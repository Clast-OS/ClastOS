from __future__ import annotations

import uuid
from typing import Any


def locate_reference(canvas: dict[str, Any], reference: str | None, curve_ids: set[str] | None = None):
    needle = (reference or "").strip().upper()
    curve_ids = curve_ids or set()
    for panel in canvas.setdefault("panels", []):
        for idx, track in enumerate(panel.setdefault("tracks", [])):
            for curve in track.get("curves", []):
                names = [curve.get("curveId"), curve.get("curveName"), curve.get("displayName")]
                text_match = needle and needle in {str(item or "").upper() for item in names}
                if curve.get("curveId") in curve_ids or text_match or (not needle and not curve_ids):
                    return panel, idx, track
    return None


def fallback_target(canvas: dict[str, Any]):
    panels = canvas.setdefault("panels", [])
    if not panels:
        panels.append({"panelId": str(uuid.uuid4()), "name": "Panel 1", "depthTrack": {"width": 80}, "tracks": []})
    panel = panels[0]
    tracks = panel.setdefault("tracks", [])
    if not tracks:
        tracks.append({"trackId": str(uuid.uuid4()), "trackType": "curve", "width": 180, "curves": []})
    return panel, len(tracks) - 1, tracks[-1]


def contains_curve(canvas: dict[str, Any], curve_id: str) -> bool:
    return any(curve.get("curveId") == curve_id for panel in canvas.get("panels", []) for track in panel.get("tracks", []) for curve in track.get("curves", []))


def plotted_colors(canvas: dict[str, Any]) -> list[str]:
    return [curve.get("color") for panel in canvas.get("panels", []) for track in panel.get("tracks", []) for curve in track.get("curves", []) if curve.get("color")]


def well_from_target(hit, canvas: dict[str, Any]) -> str | None:
    targets = [hit[2]] if hit else [track for panel in canvas.get("panels", []) for track in panel.get("tracks", [])]
    return next((curve.get("wellId") for track in targets for curve in track.get("curves", []) if curve.get("wellId")), None)
