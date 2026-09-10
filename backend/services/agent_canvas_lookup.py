from __future__ import annotations

from typing import Any

from services.agent_canvas_match_query import canvas_curve_matches


def find_canvas_curve(conn, project_id: str, well_id: str | None, name: str | None, measurement: str | None, dataset_name: str | None = None) -> dict[str, Any] | None:
    matches = canvas_curve_matches(conn, project_id, well_id, name, measurement, dataset_name)
    if not matches:
        return None
    if not dataset_name and _dataset_count(matches) > 1:
        raise ValueError(_ambiguous_message(matches))
    return matches[0]


def matching_curve_ids(conn, project_id: str, well_id: str | None, name: str | None, measurement: str | None, dataset_name: str | None = None) -> set[str]:
    matches = canvas_curve_matches(conn, project_id, well_id, name, measurement, dataset_name)
    return {match["curve_id"] for match in matches}


def _dataset_count(matches: list[dict[str, Any]]) -> int:
    return len({match["dataset_id"] for match in matches})


def _ambiguous_message(matches: list[dict[str, Any]]) -> str:
    well = matches[0].get("well_name") or "the active well"
    options = ", ".join(_dataset_option(match) for match in matches[:6])
    extra = "" if len(matches) <= 6 else f", and {len(matches) - 6} more"
    return (
        f"Multiple matching curves were found for {well}. "
        f"Ask the user which dataset to use before plotting: {options}{extra}."
    )


def _dataset_option(match: dict[str, Any]) -> str:
    name = match.get("dataset_name") or "Unnamed dataset"
    curve = match.get("curve_name") or "curve"
    points = match.get("point_count") or 0
    return f"{name} ({curve}, {points} points)"
