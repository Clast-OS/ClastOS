"""Facies / lithology interval extraction from interpretation spreadsheets.

The biostrat and formation-pressure PDFs are narrative + figures, so they yield
almost no structured formation tops. The machine-readable interpretation
spreadsheets (05.PETROPHYSICAL INTERPRETATION "Facies" workbooks) do: each row
is a depth-bounded facies or lithology interval with a real top/base depth.

These are depositional/lithologic intervals (e.g. F-TIDAL BAR, CLST-X-SLTY),
NOT formal formation tops (e.g. Brent, Statfjord). They are surfaced as
*available* typed interval data (staged, never committed to active tables, and
never written to the formation_tops dataset) so the user can decide whether to
import them. Field names say ``top_count``/``total_tops`` for the distinct
interval-boundary depths and ``intervals``/``total_intervals`` for the row
count; the two differ when boundaries repeat.
"""
from __future__ import annotations

import glob
import re
from typing import Any


def _to_float(value: Any) -> float | None:
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def extract_facies_intervals(workbook_path: str) -> dict[str, Any]:
    """Read a facies/lithology workbook into per-well depth-bounded intervals."""
    from openpyxl import load_workbook

    wb = load_workbook(workbook_path, data_only=True, read_only=True)
    try:
        ws = wb.worksheets[0]
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            return {"wells": {}, "error": "empty workbook"}
        header = rows[0]
        cols = {}
        for i, h in enumerate(header):
            if h is not None:
                cols[str(h).strip().lstrip("*").strip().lower()] = i
        need = {"common well name", "top depth (meters)", "base depth (meters)"}
        if not need.issubset(cols):
            return {"wells": {}, "error": "unrecognized facies columns"}
        wi, top, base = cols["common well name"], cols["top depth (meters)"], cols["base depth (meters)"]
        lc = cols.get("litho class")
        rp = cols.get("rock percent (%)")
        lt = cols.get("litho crv type")
        wells: dict[str, dict[str, Any]] = {}
        for r in rows[1:]:
            if not r or len(r) <= max(wi, top, base):
                continue
            well = str(r[wi]).strip() if r[wi] else None
            if not well:
                continue
            t, b = _to_float(r[top]), _to_float(r[base])
            if t is None or b is None:
                continue
            slot = wells.setdefault(well, {"tops": set(), "bases": [], "classes": set(), "types": set(), "intervals": 0})
            slot["tops"].add(round(t, 2))
            slot["bases"].append(b)
            slot["intervals"] += 1
            if lc is not None and lc < len(r) and r[lc]:
                slot["classes"].add(str(r[lc]).strip())
            if lt is not None and lt < len(r) and r[lt]:
                slot["types"].add(str(r[lt]).strip())
        return {"wells": wells}
    finally:
        wb.close()


def scan_facies_workbooks(root: str) -> dict[str, Any]:
    """Scan all facies/lithology workbooks under an interpretation folder.

    Returns per-well facies summary: interval count, unique top count, depth
    range, facies classes and curve types. This is *available* data, not loaded.
    """
    pattern = f"{root.rstrip('/')}/**/*Facies*.xlsx"
    files = sorted(glob.glob(pattern, recursive=True))
    merged: dict[str, dict[str, Any]] = {}
    for path in files:
        try:
            result = extract_facies_intervals(path)
        except Exception:
            continue
        for well, slot in (result.get("wells") or {}).items():
            g = merged.setdefault(well, {"files": 0, "intervals": 0, "tops": set(), "max_base": None, "classes": set(), "types": set()})
            g["files"] += 1
            g["intervals"] += slot["intervals"]
            g["tops"].update(slot["tops"])
            for b in slot.get("bases") or []:
                if g["max_base"] is None or b > g["max_base"]:
                    g["max_base"] = b
            g["classes"].update(slot["classes"])
            g["types"].update(slot["types"])
    wells = []
    for well, g in merged.items():
        tops = sorted(g["tops"])
        wells.append({
            "well": well,
            "files": g["files"],
            "intervals": g["intervals"],
            "top_count": len(tops),
            "depth_from": tops[0] if tops else None,
            "depth_to": g["max_base"] if g["max_base"] is not None else (tops[-1] if tops else None),
            "facies_classes": sorted(g["classes"]),
            "curve_types": sorted(g["types"]),
        })
    wells.sort(key=lambda w: -w["top_count"])
    return {
        "workbooks": len(files),
        "well_count": len(wells),
        "total_tops": sum(w["top_count"] for w in wells),
        "total_intervals": sum(w["intervals"] for w in wells),
        "wells": wells,
    }
