"""Receiver-mode and transmitter-mode STC stacking.

Port of ``build_main_stc_RT_fast.py:296-364``.

**Receiver mode (R)** — one shot per depth. The gather is split into
overlapping ``NRSA``-receiver subarrays (``NRSA`` is an odd count of receivers
between 3 and 13 the user picks; 7 matches the reference); each subarray is
referenced to its own first receiver, and the subarray maps are averaged.
Output depth reference is the receiver midpoint.

**Transmitter mode (T)** — one shot per depth, stacked over the user's odd
transmitter level count (``nshots``; 3–13 by choice, 1 = the centred shot
alone — FIG-55). Each shot uses the *centered* ``NRSA``-receiver subarray, so
the coherence belongs to the transmitter position rather than the receiver
midpoint. Every shot with a measurable first break in the selected window is
aligned to its median anchor and enters the stack. The selected level count is
therefore never silently reduced because a valid shot differs from the median.
"""
from __future__ import annotations

import numpy as np

from .stc import STCEngine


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

    ``nshots=7`` gives the validated ±3 window. ``nshots=1`` gives the single
    centered shot — transmitter mode must always compute, with or without the
    stacking option. Even counts keep the plain floor-halved window.
    """
    half = int(nshots) // 2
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


def usable_shots(
    engine: STCEngine,
    anchors,
    depth_index: int,
    n_depth: int,
    levels: int | None = None,
) -> tuple[list[int], dict]:
    """Return every anchorable shot in the selected transmitter window.

    ``levels`` overrides the window count (a depth always keeps its own window
    size; the None default reads the transmitter stack's ``nshots``). Odd
    counts of 3–13 keep the shared anchor window; 1 collapses to the centred
    shot.

    The anchor median exists only to align each map in time. It is not a
    quality gate: excluding a measurable shot because its anchor differs from
    that median makes an L11 selection silently become (for example) a
    seven-map stack. That breaks the user's ability to relate a plot to its
    selected level. Only a missing anchor prevents an individual shot from
    joining, and ``detail["reduced"]`` makes that condition explicit.
    Shared by :func:`transmitter_stack` and the lab so both can never drift.
    """
    count = int(levels) if levels is not None else int(engine.params.nshots)
    window = shot_indices(depth_index, n_depth, count)
    detail: dict = {"window": window}
    finite = [j for j in window if np.isfinite(_lookup(anchors, j, np.nan))]
    detail["finite"] = finite
    if len(finite) < 1:
        detail["reason"] = "anchor"
        return [], detail

    reference = float(np.median([_lookup(anchors, j, np.nan) for j in finite]))
    detail["reference"] = reference
    kept = finite
    detail["reason"] = None
    detail["reduced"] = len(kept) != len(window)
    return kept, detail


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

    Every shot with a measurable first break in the selected window is
    stacked. Returns ``None`` only when no shot in that window has a measurable
    first break.
    """
    kept, detail = usable_shots(engine, anchors, depth_index, n_depth)
    if not kept:
        return None

    reference = detail["reference"]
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


def sheared_start(n_receivers: int, nrsa: int, offset: int) -> int:
    """Window start for the active transmitter ``offset`` steps out.

    The report's FIG-55 construction: the ``nrsa``-receiver window shifts one
    receiver column per firing, so every active transmitter position
    interrogates the same formation-relative interval (the array walks exactly
    one receiver pitch per depth step on Sonic Scanner data). The zero-offset
    window sits centered in the array; windows that would run off either end
    are clamped — the columns stay contiguous, the construction just degrades
    gracefully for NRSA/level combinations wider than the array.
    """
    base = (int(n_receivers) - int(nrsa)) // 2
    return int(np.clip(base + int(offset), 0, int(n_receivers) - int(nrsa)))


def transmitter_synthetic_stack(
    engine: STCEngine,
    shot_maps,
    anchors,
    depth_index: int,
    n_depth: int,
) -> np.ndarray | None:
    """Average anchor-aligned sheared maps across the active transmitters.

    This is the report's FIG-55 transmitter mode: one coherence map per active
    transmitter position, where the firing ``offset`` steps from the output
    depth contributes its sheared window (see :func:`sheared_start`), each map
    is time-aligned to the window-median first break, and the maps are
    averaged at the midpoint between the active transmitters. The receiver
    budget then matches receiver mode's *nrsa*-subarray average: both modes
    average ``"levels"`` independent coherence surfaces per depth.

    ``shot_maps`` is keyed by ``(shot_index, window_start)`` — the caller
    primes the per-firing sheared maps; the pairs let adjacent depths reuse
    the same STC maps. Returns ``None`` only when nothing is usable (the
    caller falls back, it never blocks the transmitter estimate).

    # [INNOVATION] Cross-firing sheared map stacking as the transmitter product
    # Rationale: matches the report's synthetic-transmitter construction —
    # shear by one receiver column per firing keeps the formation-relative ray
    # path constant, so averaging the maps adds redundant noise realizations
    # without smearing formation detail — and gives T the same map-averaging
    # budget as R's subarray average, instead of a lone centered map.
    # Flag: Review requested — ProductBible D-122
    # Alternative: transmitter_stack's unsheared centered map stack, retained
    # as the validated reference and covered by the bit-identity fixtures.
    """
    kept, detail = usable_shots(engine, anchors, depth_index, n_depth)
    if not kept:
        return None

    n_rx = engine.geometry.n_receivers
    nrsa = int(engine.params.nrsa)
    reference = detail["reference"]
    acc = np.zeros((engine.n_slowness, engine.n_times))
    count = np.zeros_like(acc)
    for j in kept:
        start = sheared_start(n_rx, nrsa, j - depth_index)
        shot_map = _lookup(shot_maps, (j, start))
        if shot_map is None:
            continue
        # Fractional shift in time-grid steps: positive means the shot arrived
        # early and its map must move later. Same arithmetic as the reference
        # transmitter_stack so the shared contract stays verbatim.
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
