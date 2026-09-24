"""Depth unit conversion to project units on load.

One unit system per project (ft or m): file depths are converted on commit
while the raw values stay in depth_original. Unknown units pass through
unconverted (never a phantom rescale) and report applied=False.
"""
from __future__ import annotations

import itertools
import re

import numpy as np

_TO_METERS: dict[str, float] = {
    "m": 1.0,
    "ft": 0.3048,
    "in": 0.0254,
    "tenth_in": 0.00254,
    "cm": 0.01,
    "mm": 0.001,
}


def normalize_depth_unit(unit: str | None) -> str | None:
    """Canonical depth unit ('m', 'ft', 'in', 'tenth_in', 'cm', 'mm') or None."""
    if not unit:
        return None
    text = str(unit).strip().lower()
    if re.search(r"0?\.\s*1\s*in\b", text):
        # Volve-style tenth-inch counts: "0.1 in", ".1in".
        return "tenth_in"
    letters = re.sub(r"[^a-z]", "", text)
    mapping = {
        "m": "m", "meter": "m", "meters": "m", "metre": "m", "metres": "m",
        "f": "ft", "ft": "ft", "feet": "ft", "foot": "ft",
        "in": "in", "inch": "in", "inches": "in",
        "cm": "cm", "mm": "mm",
    }
    return mapping.get(letters)


def depth_conversion_factor(from_unit: str | None, project_unit: str | None) -> float | None:
    """Multiply file depths by this to reach project units; None when unknown."""
    src = normalize_depth_unit(from_unit)
    dst = normalize_depth_unit(project_unit)
    if src is None or dst is None:
        return None
    return _TO_METERS[src] / _TO_METERS[dst]


def convert_depths(
    depths: np.ndarray, from_unit: str | None, project_unit: str | None
) -> tuple[np.ndarray, float | None]:
    """Project-unit depths plus the applied factor (None = passed through)."""
    factor = depth_conversion_factor(from_unit, project_unit)
    values = np.asarray(depths, dtype=float)
    if factor is None or factor == 1.0:
        return values, factor
    return values * factor, factor


def project_unit_system(conn, project_id: str) -> str:
    """Unit system for a project, defaulting to meters when unset."""
    try:
        row = conn.execute(
            "SELECT unit_system FROM projects WHERE project_id = ?", [project_id]
        ).fetchone()
    except Exception:
        row = None
    unit = (row[0] if row and row[0] else "m") or "m"
    return str(unit)


def file_depth_unit_las(full_path: str, result: dict, well_meta: dict) -> str:
    """Most faithful DEPTH unit: raw header line first, lasio fallback.

    lasio splits ``DEPT.0.1 in`` into unit ``0.1`` and drops the ``in``,
    so the header line itself (``0.1 in``) is the only faithful source —
    but only when the unit token is numeric. Real-world headers also stuff
    junk (``UNKNOWN``, API codes) into the value slot, which must never
    pollute the unit.
    """
    try:
        from services.las_parser_service_parse import parse_las_headers

        for curve in parse_las_headers(full_path).get("curves", []) or []:
            if str(curve.get("mnemonic_original", "")).upper() in ("DEPT", "DEPTH"):
                unit = str(curve.get("unit_original", "") or "").strip()
                val = str(curve.get("unit_value", "") or "").strip()
                if re.fullmatch(r"\d*\.?\d+", unit) and val:
                    head = " ".join(itertools.takewhile(
                        lambda tok: not re.fullmatch(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", tok),
                        val.split(),
                    ))
                    if head:
                        return f"{unit} {head}"
                if unit:
                    return unit
    except Exception:
        pass
    for curve in result.get("curves", []) or []:
        if str(curve.get("mnemonic_original", "")).upper() in ("DEPT", "DEPTH"):
            return str(curve.get("unit_original", "") or "")
    return str(well_meta.get("STRT_UNIT", "") or "")
