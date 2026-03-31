"""LAS data processing — unit conversion, null resolution, QC."""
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
    common_nulls = _get_common_nulls(result)
    ranges = _get_curve_ranges(result)
    cols = list(zip(*rows))
    conversion_factor_ft_to_m = 0.3048
    conversion_factor_m_to_ft = 3.28084

    for idx, curve_def in enumerate(curves):
        raw_values = list(cols[idx])
        is_depth = (idx == 0)
        unit_orig = curve_def['unit_original'] if not is_depth else depth_unit
        factor = 1.0
        if unit_orig in ['F', 'FT', 'FEET'] and target_unit_system == 'm':
            factor = conversion_factor_ft_to_m
        elif unit_orig in ['M', 'METERS'] and target_unit_system == 'ft':
            factor = conversion_factor_m_to_ft

        converted_data = []
        original_data = []
        quality_flags = []
        curve_type = curve_def['mnemonic_standard']
        range_cfg = ranges.get(curve_type, {"min": -float('inf'), "max": float('inf')})
        flat_count = 0
        last_val = None

        for v in raw_values:
            original_data.append(v)
            is_decl_null = (declared_null is not None and abs(v - declared_null) < 1e-6)
            if is_decl_null:
                converted_data.append(None)
                quality_flags.append(3)
                flat_count = 0
                continue

            is_common_null = any(abs(v - cn) < 1e-6 for cn in common_nulls)
            if is_common_null:
                converted_data.append(None)
                quality_flags.append(1)
                flat_count = 0
                continue

            conv_v = v * factor
            converted_data.append(conv_v)
            flag = 0
            if conv_v < range_cfg['min'] or conv_v > range_cfg['max']:
                flag = 1
                result.null_summary['out_of_range_count'] += 1

            if last_val is not None and abs(v - last_val) < 1e-7:
                flat_count += 1
            else:
                if flat_count >= 10:
                    for i in range(len(quality_flags) - flat_count, len(quality_flags)):
                        quality_flags[i] = 1
                    result.null_summary['flat_line_intervals'].append({
                        "mnemonic": curve_def['mnemonic_original'],
                        "start_idx": len(quality_flags) - flat_count,
                    })
                flat_count = 1

            last_val = v
            quality_flags.append(flag)

        if flat_count >= 10:
            for i in range(len(quality_flags) - flat_count, len(quality_flags)):
                quality_flags[i] = 1
            result.null_summary['flat_line_intervals'].append({
                "mnemonic": curve_def['mnemonic_original'],
                "start_idx": len(quality_flags) - flat_count,
            })

        if is_depth:
            _detect_gaps(result, [d for d in converted_data if d is not None])

        curve_def['data'] = {
            "depth": converted_data if is_depth else [],
            "depth_original": original_data if is_depth else [],
            "values": converted_data if not is_depth else [],
            "values_original": original_data if not is_depth else [],
            "quality_flags": quality_flags,
        }
        result.curves.append(curve_def)


def _detect_gaps(result: Any, depths: List[float]) -> None:
    """Detect depth gaps in the curve data."""
    if len(depths) < 2:
        return
    step = result.well_metadata.get('STEP')
    if not step or step == 0:
        step = abs(depths[1] - depths[0])
    for i in range(1, len(depths)):
        diff = abs(depths[i] - depths[i - 1])
        if diff > abs(step) * 2.5:
            result.null_summary['depth_gaps'].append({
                "from": depths[i - 1], "to": depths[i], "gap": diff,
            })


def _get_common_nulls(result: Any) -> List[float]:
    """Get common null values from database or defaults."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute("SELECT value FROM null_value_registry").fetchall()
        return [r[0] for r in rows]
    except Exception:
        return [-999.25, -999.0, 1e30, -1e30]


def _get_curve_ranges(result: Any) -> Dict[str, Dict[str, float]]:
    """Get physical ranges for curve types from database or defaults."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute("SELECT curve_type, min_physical, max_physical FROM curve_type_ranges").fetchall()
        return {r[0]: {"min": r[1], "max": r[2]} for r in rows}
    except Exception:
        return {"GR": {"min": 0, "max": 500}}


def get_alias_map() -> Dict[str, Dict[str, Any]]:
    """Get alias mapping from database or defaults."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute("SELECT original_name, standard_mnemonic, pwls_property_id, pwls_tool_class FROM aliases").fetchall()
        return {r[0].upper(): {"mnemonic": r[1], "id": r[2], "class": r[3]} for r in rows}
    except Exception:
        return {"GAMMA": {"mnemonic": "GR", "id": "123", "class": "nuclear"}, "DEPT": {"mnemonic": "DEPTH", "id": None, "class": None}}
