"""Per-curve processing: unit conversion, null resolution, quality flags."""
from typing import List, Dict, Any


def process_single_curve(
    curve_def: Dict[str, Any],
    raw_values: List[float],
    is_depth: bool,
    factor: float,
    declared_null: Any,
    common_nulls: List[float],
    range_cfg: Dict[str, float],
    result: Any,
) -> None:
    """Apply null resolution, unit conversion and quality flags for one curve."""
    converted, original, flags = [], [], []
    flat_count = 0
    last_val = None
    for v in raw_values:
        original.append(v)
        if declared_null is not None and abs(v - declared_null) < 1e-6:
            converted.append(None)
            flags.append(3)
            flat_count = 0
            continue
        if any(abs(v - cn) < 1e-6 for cn in common_nulls):
            converted.append(None)
            flags.append(1)
            flat_count = 0
            continue
        conv_v = v * factor
        converted.append(conv_v)
        flag = 0
        if conv_v < range_cfg['min'] or conv_v > range_cfg['max']:
            flag = 1
            result.null_summary['out_of_range_count'] += 1
        if last_val is not None and abs(v - last_val) < 1e-7:
            flat_count += 1
        else:
            if flat_count >= 10:
                for i in range(len(flags) - flat_count, len(flags)):
                    flags[i] = 1
                result.null_summary['flat_line_intervals'].append(
                    {"mnemonic": curve_def['mnemonic_original'], "start_idx": len(flags) - flat_count}
                )
            flat_count = 1
        last_val = v
        flags.append(flag)
    if flat_count >= 10:
        for i in range(len(flags) - flat_count, len(flags)):
            flags[i] = 1
        result.null_summary['flat_line_intervals'].append(
            {"mnemonic": curve_def['mnemonic_original'], "start_idx": len(flags) - flat_count}
        )
    if is_depth:
        detect_depth_gaps(result, [d for d in converted if d is not None])
    curve_def['data'] = {
        "depth": converted if is_depth else [],
        "depth_original": original if is_depth else [],
        "values": converted if not is_depth else [],
        "values_original": original if not is_depth else [],
        "quality_flags": flags,
    }


def detect_depth_gaps(result: Any, depths: List[float]) -> None:
    """Detect depth gaps and record them in result.null_summary."""
    if len(depths) < 2:
        return
    step = result.well_metadata.get('STEP')
    if not step or step == 0:
        step = abs(depths[1] - depths[0])
    for i in range(1, len(depths)):
        diff = abs(depths[i] - depths[i - 1])
        if diff > abs(step) * 2.5:
            result.null_summary['depth_gaps'].append(
                {"from": depths[i - 1], "to": depths[i], "gap": diff}
            )
