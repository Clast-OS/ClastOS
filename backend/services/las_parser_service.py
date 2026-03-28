"""LAS file parsing service using lasio.

Pure parsing logic - no FastAPI, no HTTP exceptions, no database writes.
"""
import numpy as np
from typing import Dict, Any, Optional


def parse_las_file(full_path: str, preview_only: bool = False) -> Dict[str, Any]:
    """Parse a LAS file using lasio and return structured data.

    Args:
        full_path: Absolute path to the LAS file
        preview_only: If True, return sliced data for frontend preview

    Returns:
        Dictionary with curves, well metadata, and null summary
    """
    import lasio

    try:
        las = lasio.read(full_path)
    except Exception as e:
        raise RuntimeError(f"lasio failed to read file: {str(e)}")

    # Extract well metadata
    well_meta = {}
    for item in las.well:
        well_meta[item.mnemonic] = item.value

    # Map common fields
    mapped_meta = {
        "WELL": str(well_meta.get("WELL", "Unknown")),
        "UWI": str(well_meta.get("UWI", "")),
        "COMP": str(well_meta.get("COMP", "")),
        "FLD": str(well_meta.get("FLD", "")),
        "CTRY": str(well_meta.get("CTRY", "")),
        "STRT": float(well_meta.get("STRT", 0)),
        "STOP": float(well_meta.get("STOP", 0)),
        "STEP": float(well_meta.get("STEP", 0)),
        "STRT_UNIT": str(well_meta.get("UNIT", "M")),
        "NULL": float(well_meta.get("NULL", -999.25)),
    }

    # Find depth curve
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

        # Stats
        if np.any(valid_mask):
            v_min = float(np.min(values[valid_mask]))
            v_max = float(np.max(values[valid_mask]))
            v_mean = float(np.mean(values[valid_mask]))
        else:
            v_min, v_max, v_mean = 0.0, 0.0, 0.0

        curve_info = {
            "mnemonic_original": str(c.mnemonic),
            "mnemonic_standard": str(c.mnemonic),
            "unit_original": str(c.unit),
            "description": str(c.descr),
            "data": {
                "min": v_min,
                "max": v_max,
                "mean": v_mean,
            },
        }

        if preview_only:
            preview_len = min(500, len(values))
            curve_info["data"]["values"] = [
                float(v) if not np.isnan(v) else None for v in values[:preview_len]
            ]
            curve_info["data"]["quality_flags"] = [
                0 if not np.isnan(v) else 3 for v in values[:preview_len]
            ]
        else:
            curve_info["data"]["values"] = values
            curve_info["data"]["quality_flags"] = np.where(
                np.isnan(values), 3, 0
            ).astype(np.int32)

        curves_data.append(curve_info)

    result = {
        "curves": curves_data,
        "well_metadata": mapped_meta,
        "null_summary": {"declared_null_count": int(total_null_count)},
        "errors": [],
    }

    if preview_only:
        preview_len = min(500, len(primary_depths_array))
        result["primary_depths"] = primary_depths_array[:preview_len].tolist()
    else:
        result["primary_depths"] = primary_depths_array

    return result


def detect_file_type(full_path: str) -> str:
    """Detect if file is LAS or CSV based on content.

    Args:
        full_path: Absolute path to the file

    Returns:
        'las', 'csv', or 'unknown'
    """
    try:
        with open(full_path, "r", encoding="utf-8", errors="replace") as f:
            first_lines = []
            for _ in range(5):
                line = f.readline()
                if not line:
                    break
                first_lines.append(line.strip())

            # Check for LAS file (starts with ~)
            for line in first_lines:
                if line.startswith("~"):
                    return "las"

            # Check for CSV (has commas and looks like tabular data)
            for line in first_lines:
                if "," in line and len(line.split(",")) >= 2:
                    return "csv"

            return "unknown"
    except Exception:
        return "unknown"
