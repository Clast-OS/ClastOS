# Re-export shim + thin orchestrator. Preserves existing import paths.
from loaders.las_db_lookups import get_alias_map, get_common_nulls, get_curve_ranges  # noqa: F401
from loaders.las_curve_processor import process_single_curve, detect_depth_gaps  # noqa: F401
from typing import List, Dict, Any


def process_curve_data(
    result: Any,
    curves: List[Dict[str, Any]],
    rows: List[List[float]],
    target_unit_system: str,
) -> None:
    """Process raw data rows with unit conversion and null resolution."""
    if not rows:
        return
    declared_null = result.well_metadata.get('NULL')
    depth_unit = result.well_metadata.get('STRT_UNIT', 'M').upper()
    common_nulls = get_common_nulls()
    ranges = get_curve_ranges()
    cols = list(zip(*rows))
    for idx, curve_def in enumerate(curves):
        is_depth = (idx == 0)
        unit_orig = depth_unit if is_depth else curve_def['unit_original']
        factor = 1.0
        if unit_orig in ['F', 'FT', 'FEET'] and target_unit_system == 'm':
            factor = 0.3048
        elif unit_orig in ['M', 'METERS'] and target_unit_system == 'ft':
            factor = 3.28084
        curve_type = curve_def['mnemonic_standard']
        range_cfg = ranges.get(curve_type, {"min": -float('inf'), "max": float('inf')})
        process_single_curve(curve_def, list(cols[idx]), is_depth, factor, declared_null, common_nulls, range_cfg, result)
        result.curves.append(curve_def)
