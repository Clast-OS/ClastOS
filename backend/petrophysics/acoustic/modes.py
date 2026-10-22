"""Receiver-mode and transmitter-mode STC stacking.

Port of ``build_main_stc_RT_fast.py:296-364``.

**Receiver mode (R)** — one shot per depth. The 13-receiver gather is split into
overlapping 7-receiver subarrays; each subarray is referenced to its own first
receiver, and the seven coherence maps are averaged. Output depth reference is
the receiver midpoint.

**Transmitter mode (T)** — one shot per depth in a ±3 depth window. Each shot
uses the *centered* 7-receiver subarray, so the coherence belongs to the
transmitter position rather than the receiver midpoint. Shots are quality-gated
on their reference-receiver anchor time, then aligned to the window median
anchor with a fractional time shift before stacking.
"""
from __future__ import annotations

import numpy as np

from .stc import STCEngine

MIN_SHOTS = 4


def _lookup(store, key: int, default=None):
    """Index a dict, list, or array by depth index, with a default."""
    if isinstance(store, dict):
        return store.get(key, default)
    try:
        return store[key]
    except (IndexError, KeyError, TypeError):
        return default


def shot_indices(depth_index: int, n_depth: int, nshots: int = 7) -> list[int]:
    """Depth indices in the transmitter shot window for one output depth.

    ``nshots=7`` gives the validated ±3 window. Even counts are widened to the
    next odd value so the window stays centred.
    """
    half = max(1, int(nshots) // 2)
    lo = depth_index - half
    hi = depth_index + half
    return [j for j in range(lo, hi + 1) if 0 <= j < n_depth]


def receiver_map(engine: STCEngine, filtered_gather: np.ndarray) -> np.ndarray:
    """Average the overlapping-subarray STC maps for one depth.

    Accumulates in float64 in ``np.mean``'s order (sequential add, then divide),
    then casts to float32 — the D2 identity from ``_bench_stc4.py``.
    """
    params = engine.params
    n_rx = engine.geometry.n_receivers
    nrsa = int(params.nrsa)
    n_sub = n_rx - nrsa + 1
    if n_sub < 1:
        raise ValueError(
            f"A {nrsa}-receiver subarray does not fit a {n_rx}-receiver array."
        )

    acc: np.ndarray | None = None
    for start in range(n_sub):
        sub = engine.stc_map(
            filtered_gather, start, nrsa, engine.relative_offsets(start, nrsa)
        )
        acc = sub if acc is None else acc + sub
    return (acc / n_sub).astype(np.float32)


def transmitter_stack(
    engine: STCEngine,
    shot_maps,
    anchors,
    depth_index: int,
    n_depth: int,
) -> np.ndarray | None:
    """Stack anchor-aligned transmitter-mode maps around one depth.

    ``shot_maps[j]`` must be the *centered-subarray* map for shot ``j``;
    ``anchors[j]`` its reference-receiver first-break time in microseconds.
    Both accept a depth-indexed mapping or sequence.

    Returns ``None`` when too few usable shots survive the quality gate — that
    is the documented "no transmitter-mode estimate here" case, not an error.
    """
    window = shot_indices(depth_index, n_depth, int(engine.params.nshots))
    if len(window) < MIN_SHOTS:
        return None

    finite = [j for j in window if np.isfinite(_lookup(anchors, j, np.nan))]
    if len(finite) < MIN_SHOTS:
        return None

    reference = float(np.median([_lookup(anchors, j, np.nan) for j in finite]))
    tolerance = max(100.0, engine.win * engine.geometry.dt_us / 2.0)
    kept = [
        j for j in finite
        if abs(_lookup(anchors, j, np.nan) - reference) <= tolerance
    ]
    if len(kept) < MIN_SHOTS:
        return None

    acc = np.zeros((engine.n_slowness, engine.n_times))
    count = np.zeros_like(acc)
    for j in kept:
        shot_map = _lookup(shot_maps, j)
        if shot_map is None:
            continue
        # Fractional shift in time-grid steps: positive means the shot arrived
        # early and its map must move later.
        shift = (reference - _lookup(anchors, j, np.nan)) / engine.params.t_step
        i0 = int(np.floor(shift))
        frac = shift - np.floor(shift)
        acc += (1 - frac) * _shift_columns(shot_map, i0) + frac * _shift_columns(shot_map, i0 + 1)
        count += 1.0

    if count.max() <= 0:
        return None
    stacked = np.divide(acc, np.maximum(count, 1), out=np.zeros_like(acc), where=count > 0)
    return stacked.astype(np.float32)


def _shift_columns(matrix: np.ndarray, k: int) -> np.ndarray:
    """Shift a map along its time axis with zero fill (no wrap).

    Column ``t`` of the result is column ``t - k`` of the input. Out-of-range
    columns stay zero, matching the reference's ``_sh`` helper.
    """
    out = np.zeros_like(matrix)
    width = matrix.shape[1]
    if 0 <= k < width:
        out[:, k:] = matrix[:, : width - k]
    elif k < 0 and -k < width:
        out[:, : width + k] = matrix[:, -k:]
    return out
