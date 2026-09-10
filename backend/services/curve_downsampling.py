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
    depth_min, depth_max = rows[0][0], rows[-1][0]
    if depth_max - depth_min <= 0:
        return rows[:max_points]
    sampler = MinMaxBucketDownsampler(depth_min, depth_max, max_points)
    for row in rows:
        sampler.add(row)
    return sampler.result()


class MinMaxBucketDownsampler:
    """Single-pass min/max bucket sampler with output identical to
    downsample_curve_rows for the same bounds. Lets callers stream rows
    (e.g. via fetchmany) instead of materializing millions of them."""

    def __init__(self, depth_min: float, depth_max: float, max_points: int) -> None:
        self._depth_min = depth_min
        self._depth_span = depth_max - depth_min
        self._max_points = max_points
        self._bucket_count = max(1, max_points // 2)
        self._buckets: List[List[Tuple[float, Optional[float], int]]] = [
            [] for _ in range(self._bucket_count)
        ]

    def add(self, row: Tuple[float, Optional[float], int]) -> None:
        position = (row[0] - self._depth_min) / self._depth_span
        bucket_index = min(self._bucket_count - 1, int(position * self._bucket_count))
        self._buckets[bucket_index].append(row)

    def result(self) -> List[Tuple[float, Optional[float], int]]:
        sampled_rows: List[Tuple[float, Optional[float], int]] = []
        for bucket in self._buckets:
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
                if len(dedup) == self._max_points:
                    break
        return dedup
