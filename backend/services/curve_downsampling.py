"""Curve downsampling — min/max bucket sampling."""
from __future__ import annotations
from typing import List, Optional, Tuple


def downsample_curve_rows(
    rows: List[Tuple[float, Optional[float], int]],
    max_points: int,
) -> List[Tuple[float, Optional[float], int]]:
    """Downsample curve data using min/max bucket sampling."""
    if len(rows) <= max_points:
        return rows
    bucket_count = max(1, max_points // 2)
    depth_min, depth_max = rows[0][0], rows[-1][0]
    depth_span = depth_max - depth_min
    if depth_span <= 0:
        return rows[:max_points]
    buckets: List[List[Tuple[float, Optional[float], int]]] = [[] for _ in range(bucket_count)]
    for row in rows:
        position = (row[0] - depth_min) / depth_span
        bucket_index = min(bucket_count - 1, int(position * bucket_count))
        buckets[bucket_index].append(row)
    sampled_rows: List[Tuple[float, Optional[float], int]] = []
    for bucket in buckets:
        if not bucket:
            continue
        valid_rows = [row for row in bucket if row[2] != 3 and row[1] is not None]
        if not valid_rows:
            sampled_rows.append(bucket[0])
            continue
        min_row = min(valid_rows, key=lambda row: float(row[1]))
        max_row = max(valid_rows, key=lambda row: float(row[1]))
        chosen = [min_row] if min_row == max_row else ([min_row, max_row] if min_row[0] <= max_row[0] else [max_row, min_row])
        sampled_rows.extend(chosen)
    sampled_rows.sort(key=lambda row: row[0])
    dedup, seen = [], set()
    for row in sampled_rows:
        if row[0] not in seen:
            dedup.append(row)
            seen.add(row[0])
            if len(dedup) == max_points:
                break
    return dedup
