from __future__ import annotations


def visual_specs(sop: dict, persisted: list[dict] | None = None) -> list[dict]:
    curves = persisted or []
    specs = []
    for item in sop.get("visual_outputs", []):
        kind = item.get("type")
        if kind == "crossplot":
            specs.append(_crossplot(item, curves))
        elif kind == "histogram":
            specs.append(_histogram(item, curves))
        else:
            specs.append({"type": kind or "unknown", "status": "unsupported", "config": item})
    return specs


def _crossplot(item: dict, curves: list[dict]) -> dict:
    return {
        "type": "crossplot",
        "status": "spec",
        "x": item.get("x") or item.get("x_curve"),
        "y": item.get("y") or item.get("y_curve"),
        "color": item.get("color"),
        "persisted_curve_ids": [row.get("curve_id") for row in curves],
    }


def _histogram(item: dict, curves: list[dict]) -> dict:
    return {
        "type": "histogram",
        "status": "spec",
        "curve": item.get("curve"),
        "group_by": item.get("group_by"),
        "persisted_curve_ids": [row.get("curve_id") for row in curves],
    }
