"""LAS file parsing using lasio."""
import numpy as np
from typing import Dict, Any


DLIS_REFUSAL = (
    "DLIS files are inventoried, not parsed, by parse_las_file (LAS only): "
    "scope holdings with inventory_dlis_holdings, then parse the frame with "
    "parse_dlis_file or the analyze_dlis agent tool."
)


def parse_las_file(full_path: str, preview_only: bool = False) -> Dict[str, Any]:
    if full_path.lower().endswith((".dlis", ".lis")):
        raise RuntimeError(DLIS_REFUSAL)
    import lasio
    try:
        las = lasio.read(full_path)
    except Exception as e:
        raise RuntimeError(f"lasio failed to read file: {str(e)}")
    well_meta = {item.mnemonic: item.value for item in las.well}
    mapped_meta = {"WELL": str(well_meta.get("WELL", "Unknown")), "UWI": str(well_meta.get("UWI", "")), "COMP": str(well_meta.get("COMP", "")), "FLD": str(well_meta.get("FLD", "")), "CTRY": str(well_meta.get("CTRY", "")), "STRT": float(well_meta.get("STRT", 0)), "STOP": float(well_meta.get("STOP", 0)), "STEP": float(well_meta.get("STEP", 0)), "STRT_UNIT": str(well_meta.get("UNIT", "M")), "NULL": float(well_meta.get("NULL", -999.25))}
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
