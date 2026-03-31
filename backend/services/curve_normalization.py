"""Curve value normalization — handle nulls and quality flags."""
from __future__ import annotations
from typing import List, Optional, Tuple


def normalize_curve_values(
    rows: List[Tuple[float, Optional[float], int]],
) -> Tuple[List[float], List[Optional[float]], List[int], int]:
    """Normalize curve values, handling nulls and quality flags."""
    depths, values, quality_flags, null_count = [], [], [], 0
    for depth, value, quality_flag in rows:
        depths.append(float(depth))
        quality_flags.append(int(quality_flag))
        if quality_flag == 3 or value is None:
            values.append(None)
            null_count += 1
        else:
            values.append(float(value))
    return depths, values, quality_flags, null_count
