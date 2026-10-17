"""Tie-point depth warping for depth alignment.

Semantics carried over from the radiant-helix DTW prototype (itself a port of
the original DTW_new.py): tie points map a reference depth to the matching
target depth. Between tie points the mapping is piecewise linear; outside the
tie-point range the shift of the nearest tie point is held constant. Target
values are resampled onto the reference depth grid with bracketed linear
interpolation; a null sample falls back to its non-null neighbour, and depths
outside the target range stay null.

``extend_warp_grid`` widens the reference grid to the mapped target extent
before resampling, so a shift that pushes target data past either end of the
reference range extends the saved curve instead of cutting the data off. It
mirrors ``extendWarpedDepths`` in
``src/renderer/features/depth-align/warp.ts`` 1:1.

ClastOS fixes over the prototype:
- the prototype assumed a uniform sample rate (``depthStep`` arithmetic); here
  every lookup uses the real depth arrays, so non-uniform sampling and gaps
  are safe;
- anchor validation lives here (plain-English ValueError) instead of being
  the caller's job.

Pure computation only: no FastAPI, no database, no project IO.
This package is also where DTW feature matching will land later.
"""
from __future__ import annotations

from typing import Iterable, Sequence, Tuple

import numpy as np

AnchorPair = Tuple[float, float]


def prepare_anchors(anchors: Iterable[Sequence[float]]) -> np.ndarray:
    """Sort tie points by reference depth and validate geological monotonicity.

    A depth alignment must not fold either curve back on itself, so both the
    reference and the target depths of the tie points must be strictly
    increasing after sorting. Raises ``ValueError`` with a plain-English
    message when the tie points cannot be used.
    """
    pairs = [(float(pair[0]), float(pair[1])) for pair in anchors]
    if not pairs:
        raise ValueError("At least one tie point is required.")
    arr = np.asarray(pairs, dtype=float)
    if not np.all(np.isfinite(arr)):
        raise ValueError("Tie point depths must be finite numbers.")
    arr = arr[np.argsort(arr[:, 0], kind="stable")]
    if np.any(np.diff(arr[:, 0]) <= 0.0):
        raise ValueError("Tie points must have strictly increasing reference depths.")
    if np.any(np.diff(arr[:, 1]) <= 0.0):
        raise ValueError("Tie points must have strictly increasing target depths.")
    return arr


def map_ref_to_target_depth(ref_depth: float, prepared: np.ndarray) -> float:
    """Map a reference depth to the corresponding target depth.

    ``prepared`` must come from :func:`prepare_anchors` (sorted, validated).
    """
    if np.any(prepared[:, 0] == ref_depth):
        # Exact tie point: snap so floating point noise cannot leak in.
        idx = int(np.searchsorted(prepared[:, 0], ref_depth, side="left"))
        idx = min(idx, len(prepared) - 1)
        return float(prepared[idx, 1])
    return float(_map_depths(np.asarray([ref_depth], dtype=float), prepared)[0])


def _map_depths(ref_depths: np.ndarray, prepared: np.ndarray) -> np.ndarray:
    refs, tgts = prepared[:, 0], prepared[:, 1]
    out = np.empty(ref_depths.shape, dtype=float)
    left = ref_depths <= refs[0]
    right = ref_depths >= refs[-1]
    out[left] = ref_depths[left] + (tgts[0] - refs[0])
    out[right] = ref_depths[right] + (tgts[-1] - refs[-1])
    middle = ~(left | right)
    if np.any(middle):
        mid = ref_depths[middle]
        i = np.searchsorted(refs, mid, side="right") - 1
        span = refs[i + 1] - refs[i]
        t = (mid - refs[i]) / span
        out[middle] = tgts[i] + t * (tgts[i + 1] - tgts[i])
    return out


def map_target_to_ref_depth(tgt_depth: float, prepared: np.ndarray) -> float:
    """Inverse of :func:`map_ref_to_target_depth` (target depth → reference depth).

    ``prepared`` must come from :func:`prepare_anchors` (sorted, validated).
    """
    refs, tgts = prepared[:, 0], prepared[:, 1]
    if tgt_depth <= tgts[0]:
        return float(tgt_depth + (refs[0] - tgts[0]))
    if tgt_depth >= tgts[-1]:
        return float(tgt_depth + (refs[-1] - tgts[-1]))
    i = int(np.searchsorted(tgts, tgt_depth, side="right")) - 1
    span = tgts[i + 1] - tgts[i]
    t = (tgt_depth - tgts[i]) / span
    return float(refs[i] + t * (refs[i + 1] - refs[i]))


# Per-side cap on synthesized extension samples: a pathological shift must not
# explode the stored curve. Mirrored by the renderer preview twin.
MAX_EXTENSION_SAMPLES = 512


def _median_depth_step(depths: np.ndarray) -> float | None:
    """Median spacing of an ascending depth grid; None when no usable step exists."""
    diffs = np.diff(np.asarray(depths, dtype=float))
    diffs = diffs[np.isfinite(diffs) & (diffs > 0)]
    if diffs.size == 0:
        return None
    return float(np.median(diffs))


def _uniform_samples(start: float, stop: float, step: float) -> np.ndarray:
    """Ascending samples from ``start`` to ``stop`` inclusive, spacing ≤ step, capped."""
    span = stop - start
    count = int(min(max(np.ceil(span / step), 1), MAX_EXTENSION_SAMPLES))
    return np.linspace(start, stop, count + 1)


def extend_warp_grid(
    ref_depths: Sequence[float],
    tgt_depths: Sequence[float],
    anchors: Iterable[Sequence[float]],
) -> np.ndarray:
    """Extend an ascending reference depth grid so a warped target is covered in full.

    The warp resamples the target onto the reference grid, so when the tie
    points shift target data past the reference range the resampled curve
    would be cut off at the top or the bottom; this adds samples from the
    reference ends out to the mapped target extent (target top/bottom mapped
    back to reference depths). Returns the input grid when nothing extends.
    """
    prepared = prepare_anchors(anchors)
    ref = np.asarray(ref_depths, dtype=float)
    tgt = np.asarray(tgt_depths, dtype=float)
    if ref.size < 2 or tgt.size < 2:
        return ref
    ref_top, ref_bottom = float(ref[0]), float(ref[-1])
    mapped_top = map_target_to_ref_depth(float(tgt[0]), prepared)
    mapped_bottom = map_target_to_ref_depth(float(tgt[-1]), prepared)
    step = _median_depth_step(ref)
    if step is None:
        return ref
    pieces = []
    if ref_top - mapped_top > step * 1e-9:
        pieces.append(_uniform_samples(mapped_top, ref_top, step)[:-1])
    pieces.append(ref)
    if mapped_bottom - ref_bottom > step * 1e-9:
        pieces.append(_uniform_samples(ref_bottom, mapped_bottom, step)[1:])
    if len(pieces) == 1:
        return ref
    return np.concatenate(pieces)


def warp_to_reference(
    ref_depths: Sequence[float],
    tgt_depths: Sequence[float],
    tgt_values: Sequence[float],
    anchors: Iterable[Sequence[float]],
) -> np.ndarray:
    """Resample target values onto the reference depth grid through the tie points.

    Returns a float array aligned with ``ref_depths`` (nulls as NaN).
    Raises ``ValueError`` when the tie points are invalid.
    """
    prepared = prepare_anchors(anchors)
    ref_grid = np.asarray(ref_depths, dtype=float)
    tgt_grid = np.asarray(tgt_depths, dtype=float)
    tgt_vals = np.asarray(tgt_values, dtype=float)
    out = np.full(ref_grid.shape, np.nan, dtype=float)
    if ref_grid.size == 0 or tgt_grid.size < 2:
        return out

    target_depths = _map_depths(ref_grid, prepared)
    j = np.searchsorted(tgt_grid, target_depths, side="right")
    j = np.clip(j, 1, tgt_grid.size - 1)
    d0, d1 = tgt_grid[j - 1], tgt_grid[j]
    v0, v1 = tgt_vals[j - 1], tgt_vals[j]
    span = d1 - d0
    frac = np.where(span > 0.0, (target_depths - d0) / np.where(span > 0.0, span, 1.0), 0.0)
    interp = v0 + frac * (v1 - v0)
    v0_null, v1_null = ~np.isfinite(v0), ~np.isfinite(v1)
    sampled = np.where(
        v0_null & v1_null, np.nan,
        np.where(v0_null, v1, np.where(v1_null, v0, interp)),
    )
    in_range = (target_depths >= tgt_grid[0]) & (target_depths <= tgt_grid[-1])
    return np.where(in_range, sampled, np.nan)
