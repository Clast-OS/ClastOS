from __future__ import annotations

from typing import Any

import numpy as np

from services.workflow_vshale_config import normalize_vshale_config


def row_key(primary: dict[str, Any]) -> str:
    zones = primary.get("zones") or primary.get("intervals") or []
    if len(zones) == 1 and zones[0].get("zone_id"):
        return f'{primary["well_id"]}:{zones[0]["zone_id"]}'
    return f'{primary["well_id"]}:full'


def row_config(config: dict[str, Any], primary: dict[str, Any]) -> dict[str, Any]:
    patch = (config.get("endpoint_overrides") or {}).get(row_key(primary), {})
    return normalize_vshale_config({**config, **patch})


def zone_config(config: dict[str, Any], well_id: str, zone_id: str) -> dict[str, Any]:
    """Effective config for one zone: global, then the well:full patch,
    then the well:zone patch. Zones without an explicit patch resolve
    exactly like the well level, so untouched zones never shift."""
    merged = dict(config)
    overrides = config.get("endpoint_overrides") or {}
    for key in (f"{well_id}:full", f"{well_id}:{zone_id}"):
        patch = overrides.get(key)
        if isinstance(patch, dict):
            merged.update(patch)
    return normalize_vshale_config(merged)


def zone_override(config: dict[str, Any], well_id: str, zone_id: str) -> dict[str, Any]:
    patch = (config.get("endpoint_overrides") or {}).get(f"{well_id}:{zone_id}")
    return patch if isinstance(patch, dict) and patch else {}


def stats(values: np.ndarray) -> dict[str, float] | None:
    valid = np.asarray(values[np.isfinite(values)], dtype=float)
    if valid.size == 0:
        return None
    ordered = np.sort(valid)
    return {
        "p5": _at(ordered, 0.05),
        "p95": _at(ordered, 0.95),
        "min_value": float(ordered[0]),
        "max_value": float(ordered[-1]),
        "mean": float(np.mean(ordered)),
        "median": float(np.median(ordered)),
    }


_VALID_SOURCES = {"manual", "default_10", "default_150", "p5", "p95", "min_value", "max_value", "mean", "median"}


def resolve_endpoint(
    kind: str,
    config: dict[str, Any],
    local: dict[str, float] | None,
    global_: dict[str, float] | None,
) -> float:
    source = str(config.get(f"gr_{kind}_source") or ("p5" if kind == "min" else "p95"))
    manual = config.get(f"gr_{kind}_manual")
    if source == "manual":
        if manual is None:
            raise ValueError(f"Manual GR {kind} is not set.")
        return float(manual)
    if source == "default_10":
        return 10.0
    if source == "default_150":
        return 150.0
    if source == "global_p5":
        return _stat(global_, "p5", "Global P5")
    if source == "global_p95":
        return _stat(global_, "p95", "Global P95")
    if source not in _VALID_SOURCES:
        raise ValueError(f"Unknown GR {kind} source '{source}'. Valid: {', '.join(sorted(_VALID_SOURCES))}.")
    return _stat(local, source, source)


def _at(values: np.ndarray, ratio: float) -> float:
    return float(np.percentile(values, ratio * 100, method="linear"))


def _stat(source: dict[str, float] | None, key: str, label: str) -> float:
    if source is None or key not in source:
        raise ValueError(f"{label} is unavailable for the selected scope.")
    return float(source[key])
