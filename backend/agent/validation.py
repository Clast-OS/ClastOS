from typing import Any

BOUNDS: dict[str, dict[str, float]] = {
    "gr": {"min": 0, "max": 500},
    "nphi": {"min": -0.15, "max": 0.45},
    "rhob": {"min": 1.0, "max": 3.0},
    "dt": {"min": 40, "max": 240},
    "vshale": {"min": 0, "max": 1},
    "vsh": {"min": 0, "max": 1},
    "porosity": {"min": 0, "max": 0.5},
    "sw": {"min": 0, "max": 1},
    "permeability": {"min": 0, "max": 1_000_000},
}


def validate_tool_result(name: str, value: Any) -> dict | None:
    payload = value if isinstance(value, dict) else {}
    curves = _extract_curves(name, payload)
    if not curves:
        return None
    issues = []
    for cname, vals in curves:
        bounds = _find_bounds(cname)
        if not bounds or not vals:
            continue
        for v in vals:
            if v is None:
                continue
            if v < bounds["min"] or v > bounds["max"]:
                issues.append(f"{cname}={v:.2f} outside [{bounds['min']}, {bounds['max']}]")
                break
    if not issues:
        return None
    return {"confidence": "low", "tool": name, "issues": issues}


def _extract_curves(name: str, payload: dict) -> list[tuple[str, list[float]]]:
    if name in ("calculate_vshale",):
        result = []
        for k, v in payload.items():
            if isinstance(v, dict) and "values" in v:
                result.append((k, v["values"]))
        return result
    if name in ("read_curve_data",):
        vals = payload.get("values") or payload.get("data", [])
        return [(payload.get("curve_name", "curve"), vals)] if isinstance(vals, list) else []
    return []


def _find_bounds(curve_name: str) -> dict | None:
    return BOUNDS.get(curve_name.lower().replace("_", ""))
