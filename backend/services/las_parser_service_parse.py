"""LAS file parsing using lasio."""
import re
from typing import Any, Dict

import numpy as np


DLIS_REFUSAL = (
    "DLIS files are inventoried, not parsed, by parse_las_file (LAS only): "
    "scope holdings with inventory_dlis_holdings, then parse the frame with "
    "parse_dlis_file or the analyze_dlis agent tool."
)


def _to_float(value: Any, default: float) -> float:
    """Coerce a lasio header value to float, extracting embedded numerics.

    Real-world headers like ``STRT.0.1 in  78840.0`` make lasio return the
    value as ``'in  78840.0'`` (unit split on the wrong token). Take the
    trailing numeric token instead of crashing the whole analyze/commit.
    """
    try:
        return float(value)
    except (TypeError, ValueError):
        pass
    matches = re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", str(value))
    for token in reversed(matches):
        try:
            return float(token)
        except ValueError:
            continue
    return default


HEADER_BYTES = 1 << 19


def _header_number(head_part: str) -> float | None:
    """Last numeric token before the ':' of a header line, or None.

    Handles embedded-unit depths like ``STRT.0.1 in  78840.0`` (yields
    78840.0) while staying honest about truly missing values like
    ``STOP.M  :`` (yields None instead of a phantom zero).
    """
    matches = re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", head_part)
    for token in reversed(matches):
        try:
            return float(token)
        except ValueError:
            continue
    return None


def parse_las_headers(full_path: str) -> Dict[str, Any]:
    """Header-only LAS parse: ~V/~W/~C sections, first 512KB, no data arrays.

    Milliseconds on multi-MB files (lasio reads the whole file). Returns the
    same well_metadata/curve shape as parse_las_file minus data statistics,
    for agent previews and archive surveys. Full arrays stay behind
    parse_las_file, which the import wizard and commit path keep using.
    """
    if full_path.lower().endswith((".dlis", ".lis")):
        raise RuntimeError(DLIS_REFUSAL)
    from loaders.las_header_utils import parse_header_line
    from loaders.las_section_splitter import split_sections

    try:
        with open(full_path, "rb") as handle:
            head = handle.read(HEADER_BYTES).decode("utf-8", errors="replace")
    except OSError as exc:
        raise RuntimeError(f"Could not read file headers: {exc}") from exc
    sections = split_sections(head)
    if "WELL" not in sections or "CURVE" not in sections:
        raise RuntimeError("No WELL/CURVE header in the first 512KB of file.")
    meta: Dict[str, Any] = {}
    strt_unit = ""
    for line in sections["WELL"].splitlines():
        item = parse_header_line(line)
        if not item:
            continue
        mnem, unit, val, _desc = item
        if mnem in ("STRT", "STOP", "STEP", "NULL"):
            number = _header_number(val)
            if number is not None:
                meta[mnem] = number
            if mnem == "STRT":
                strt_unit = unit
        else:
            meta[mnem] = val
    curves = []
    for line in sections["CURVE"].splitlines():
        item = parse_header_line(line)
        if item:
            curves.append({
                "mnemonic_original": item[0],
                "unit_original": item[1],
                # Raw value token (e.g. the "in" of "DEPT.0.1 in"): lasio
                # drops it, so unit converters read the pair, not unit alone.
                "unit_value": item[2],
                "description": item[3],
            })
    well_metadata = {
        "WELL": str(meta.get("WELL", "Unknown")),
        "UWI": str(meta.get("UWI", "")),
        "COMP": str(meta.get("COMP", "")),
        "FLD": str(meta.get("FLD", "")),
        "CTRY": str(meta.get("CTRY", "")),
        "STRT": meta.get("STRT", 0.0),
        "STOP": meta.get("STOP", 0.0),
        "STEP": meta.get("STEP", 0.0),
        "STRT_UNIT": strt_unit or "M",
        "NULL": meta.get("NULL", -999.25),
    }
    return {"well_metadata": well_metadata, "curves": curves, "header_only": True}


def parse_las_file(full_path: str, preview_only: bool = False) -> Dict[str, Any]:
    if full_path.lower().endswith((".dlis", ".lis")):
        raise RuntimeError(DLIS_REFUSAL)
    import lasio
    try:
        las = lasio.read(full_path)
    except Exception as e:
        raise RuntimeError(f"lasio failed to read file: {str(e)}")
    well_meta = {item.mnemonic: item.value for item in las.well}
    mapped_meta = {"WELL": str(well_meta.get("WELL", "Unknown")), "UWI": str(well_meta.get("UWI", "")), "COMP": str(well_meta.get("COMP", "")), "FLD": str(well_meta.get("FLD", "")), "CTRY": str(well_meta.get("CTRY", "")), "STRT": _to_float(well_meta.get("STRT", 0), 0.0), "STOP": _to_float(well_meta.get("STOP", 0), 0.0), "STEP": _to_float(well_meta.get("STEP", 0), 0.0), "STRT_UNIT": str(well_meta.get("UNIT", "M")), "NULL": _to_float(well_meta.get("NULL", -999.25), -999.25)}
    depth_curve = None
    for c in las.curves:
        if c.mnemonic.upper() in ("DEPT", "DEPTH"):
            depth_curve = c
            break
    if not depth_curve:
        depth_curve = las.curves[0]
    primary_depths_array = depth_curve.data
    curves_data = []
    total_null_count = 0
    for c in las.curves:
        values = c.data
        valid_mask = ~np.isnan(values)
        total_null_count += int(np.sum(~valid_mask))
        if np.any(valid_mask):
            v_min, v_max, v_mean = float(np.min(values[valid_mask])), float(np.max(values[valid_mask])), float(np.mean(values[valid_mask]))
        else:
            v_min, v_max, v_mean = 0.0, 0.0, 0.0
        curve_info = {"mnemonic_original": str(c.mnemonic), "mnemonic_standard": str(c.mnemonic), "unit_original": str(c.unit), "description": str(c.descr), "data": {"min": v_min, "max": v_max, "mean": v_mean}}
        if preview_only:
            preview_len = min(500, len(values))
            curve_info["data"]["values"] = [float(v) if not np.isnan(v) else None for v in values[:preview_len]]
            curve_info["data"]["quality_flags"] = [0 if not np.isnan(v) else 3 for v in values[:preview_len]]
        else:
            curve_info["data"]["values"] = values
            curve_info["data"]["quality_flags"] = np.where(np.isnan(values), 3, 0).astype(np.int32)
        curves_data.append(curve_info)
    result = {"curves": curves_data, "well_metadata": mapped_meta, "null_summary": {"declared_null_count": int(total_null_count)}, "errors": []}
    if preview_only:
        result["primary_depths"] = primary_depths_array[:min(500, len(primary_depths_array))].tolist()
    else:
        result["primary_depths"] = primary_depths_array
    return result
