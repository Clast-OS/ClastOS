"""Peak picking, physics gates, and depth-ordered tracking.

Port of ``build_main_stc_RT_fast.py:409-516`` and ``:564-610``.

The two modes are picked deliberately differently:

- **P is memoryless.** Candidates are restricted to the P band and accepted
  fastest-first, so a strong shear arrival can never drag the compressional pick
  upward and trap both modes in a swap.
- **S is prior-guided.** The previous accepted S pick biases the candidate
  ordering, and the P band is excluded so S cannot silently lock onto the P
  head wave.

Both then pass the same head-wave gates (coherence, mud slowness, intercept
causality). A rejected depth is recorded with *why* it was rejected, which is
what the run summary reports.
"""
from __future__ import annotations

from typing import Any

import numpy as np

from .stc import STCEngine

GAP_KEYS = ("weak", "band", "mud", "t0lo", "t0hi")


def empty_gap_stats() -> dict[str, int]:
    return {key: 0 for key in GAP_KEYS}


def _tally(stats: dict[str, int] | None, reason: str | None) -> None:
    if stats is not None and reason is not None:
        stats[reason] = stats.get(reason, 0) + 1


def local_maxima(
    profile: np.ndarray,
    slowness: np.ndarray,
    lo: float,
    hi: float,
    exclude: float | None = None,
    exclude_width: float = 20.0,
    shoulder: float = 0.6,
) -> list[int]:
    """Candidate slowness indices: in-band local maxima above a shoulder.

    Verbatim port of ``local_maxima``. Edges are never candidates. Falls back to
    the band maximum when no interior peak clears the shoulder.
    """
    mask = (slowness >= lo) & (slowness <= hi)
    if exclude is not None and np.isfinite(exclude):
        mask &= np.abs(slowness - exclude) >= exclude_width - 1e-9
    top = profile[mask].max() if mask.any() else -1.0
    n = len(profile)
    idx = [
        i
        for i in np.where(mask)[0]
        if 0 < i < n - 1
        if profile[i] > 0
        and profile[i] >= shoulder * top
        and profile[i] >= profile[i - 1]
        and profile[i] >= profile[i + 1]
        and (profile[i] > profile[i - 1] or profile[i] > profile[i + 1])
    ]
    if not idx and mask.any():
        idx = [int(np.argmax(np.where(mask, profile, -1)))]
    return idx


def refine(index: int, profile: np.ndarray, slowness: np.ndarray) -> float:
    """Parabolic sub-grid peak refinement.

    Verbatim port of ``refine``: only a strict maximum (negative curvature) is
    refined, and the offset is clamped to one grid step.
    """
    if index <= 0 or index >= len(slowness) - 1:
        return float(slowness[index])
    y0, y1, y2 = profile[index - 1], profile[index], profile[index + 1]
    curvature = y0 - 2 * y1 + y2
    offset = 0.5 * (y0 - y2) / curvature if curvature < -1e-12 else 0.0
    step = slowness[1] - slowness[0] if len(slowness) > 1 else 0.0
    return float(slowness[index] + max(-1, min(1, offset)) * step)


def intercept_time(tau_index: np.ndarray, index: int, times: np.ndarray) -> float:
    """Arrival time at the reference receiver for a slowness index.

    ``tau_index`` comes from :func:`stc.reduce_map`, i.e. ``coh.argmax(axis=1)``
    over the *full* time axis — matching the original's ``_tau`` exactly.
    """
    return float(times[int(tau_index[index])])


def gap_reason(
    profile: np.ndarray,
    tau_index: np.ndarray,
    index: int,
    engine: STCEngine,
) -> str | None:
    """Why a candidate is not a valid head-wave pick, or ``None`` if it is.

    Evaluation order is part of the contract: ``weak`` is reported before
    ``mud``, which is reported before the intercept-time gates.
    """
    params = engine.params
    if profile[index] < params.coh_thr:
        return "weak"

    slowness = refine(index, profile, engine.slowness)
    if not np.isfinite(slowness) or slowness >= params.mud_dt:
        return "mud"

    intercept = intercept_time(tau_index, index, engine.times) - slowness * engine.geometry.zref_ft
    if intercept < params.t0_min:
        return "t0lo"
    if intercept > params.t0_max:
        return "t0hi"
    return None


def pick_p(
    profile: np.ndarray,
    tau_index: np.ndarray,
    engine: STCEngine,
    stats: dict[str, int] | None = None,
) -> tuple[float, int, float, str | None]:
    """Compressional pick: the fastest strong peak that passes the gates.

    Returns ``(slowness, index, tau_us, gap_reason)``. On a gap the first three
    are ``(nan, -1, nan)``.
    """
    params = engine.params
    candidates = local_maxima(profile, engine.slowness, params.p_lo, params.p_hi)
    if not candidates:
        _tally(stats, "weak")
        return np.nan, -1, np.nan, "weak"

    strongest = max(profile[i] for i in candidates)
    floor = max(0.85 * strongest, params.coh_thr)
    strong = sorted(
        [i for i in candidates if profile[i] >= floor], key=lambda i: engine.slowness[i]
    )
    if not strong:
        _tally(stats, "weak")
        return np.nan, -1, np.nan, "weak"

    for index in strong:
        if gap_reason(profile, tau_index, index, engine) is None:
            return (
                refine(index, profile, engine.slowness),
                index,
                intercept_time(tau_index, index, engine.times),
                None,
            )

    worst = max(strong, key=lambda i: profile[i])
    reason = gap_reason(profile, tau_index, worst, engine)
    _tally(stats, reason)
    return np.nan, -1, np.nan, reason


def guided(
    profile: np.ndarray,
    tau_index: np.ndarray,
    engine: STCEngine,
    lo: float,
    hi: float,
    prior: float | None,
    exclude: float | None = None,
    exclude_width: float | None = None,
    fastest: bool = False,
    stats: dict[str, int] | None = None,
) -> tuple[float, int, float, str | None]:
    """Prior-guided pick used for shear.

    Without a prior the candidates are ordered by coherence (or fastest-first
    when ``fastest``); with a prior they are ordered by distance to it.
    """
    params = engine.params
    width = params.s_w if exclude_width is None else exclude_width
    candidates = local_maxima(profile, engine.slowness, lo, hi, exclude, width)
    if not candidates:
        _tally(stats, "weak")
        return np.nan, -1, np.nan, "weak"

    if prior is None or not np.isfinite(prior):
        if fastest:
            strongest = max(profile[i] for i in candidates)
            ordered = sorted(
                [i for i in candidates if profile[i] >= 0.85 * strongest],
                key=lambda i: engine.slowness[i],
            )
            if not ordered:
                ordered = sorted(candidates, key=lambda i: profile[i], reverse=True)
        else:
            ordered = sorted(candidates, key=lambda i: profile[i], reverse=True)
    else:
        ordered = sorted(
            candidates, key=lambda i: (abs(engine.slowness[i] - prior), -profile[i])
        )

    for index in ordered:
        if gap_reason(profile, tau_index, index, engine) is None:
            return (
                refine(index, profile, engine.slowness),
                index,
                intercept_time(tau_index, index, engine.times),
                None,
            )

    worst = max(candidates, key=lambda i: profile[i])
    reason = gap_reason(profile, tau_index, worst, engine)
    _tally(stats, reason)
    return np.nan, -1, np.nan, reason


def median_filter_nan(values: np.ndarray, width: int = 5) -> np.ndarray:
    """NaN-aware running median used to despike a pick log.

    Verbatim port of ``medfilt``: a window with no finite sample stays NaN.
    """
    array = np.asarray(values, dtype=float)
    n = array.size
    half = width // 2
    out = np.full(n, np.nan)
    for i in range(n):
        window = array[max(0, i - half): min(n, i + half + 1)]
        window = window[np.isfinite(window)]
        if window.size:
            out[i] = np.median(window)
    return out


def track(
    profiles: np.ndarray,
    tau_indices: np.ndarray,
    engine: STCEngine,
    direction: str = "bottom_to_top",
) -> tuple[dict[str, Any], dict[str, int], dict[str, int]]:
    """Pick P and S across depth for one mode.

    ``profiles`` and ``tau_indices`` are ``(n_depth, n_slowness)``; a depth with
    no transmitter-mode estimate carries ``NaN`` and is skipped.

    Returns ``(logs, p_gap_stats, s_gap_stats)`` where ``logs`` holds the raw and
    despiked picks plus coherence and intercept time per depth.
    """
    if direction not in ("bottom_to_top", "top_to_bottom"):
        raise ValueError(f"Unknown tracking direction: {direction!r}")

    params = engine.params
    n_depth = int(profiles.shape[0])
    log_p = np.full(n_depth, np.nan)
    log_s = np.full(n_depth, np.nan)
    tau_p = np.full(n_depth, np.nan)
    tau_s = np.full(n_depth, np.nan)
    coh_p = np.full(n_depth, np.nan)
    coh_s = np.full(n_depth, np.nan)
    peaks_p: list[tuple[float, float, float] | None] = [None] * n_depth
    peaks_s: list[tuple[float, float, float] | None] = [None] * n_depth
    stats_p = empty_gap_stats()
    stats_s = empty_gap_stats()
    prior_s: float | None = None

    order = range(n_depth - 1, -1, -1) if direction == "bottom_to_top" else range(n_depth)
    for di in order:
        profile = profiles[di]
        if profile is None or not np.any(np.isfinite(profile)):
            continue
        tau_row = tau_indices[di]

        slow_p, index_p, tau_p_us, _ = pick_p(profile, tau_row, engine, stats_p)
        p_value = slow_p if np.isfinite(slow_p) else np.nan

        # Vp/Vs-coupled S band, plus a static P-band exclusion when P is
        # missing so shear can never lock the compressional arrival.
        if np.isfinite(p_value):
            s_lo = max(params.s_lo, params.vr_lo * p_value)
            s_hi = min(params.s_hi, params.vr_hi * p_value)
            exclude, exclude_width = p_value, params.s_w
        else:
            s_lo, s_hi = params.s_lo, params.s_hi
            exclude = 0.5 * (params.p_lo + params.p_hi)
            exclude_width = 0.5 * (params.p_hi - params.p_lo)

        s_value = np.nan
        tau_s_us = np.nan
        index_s = -1
        if s_lo > s_hi + 1e-9:
            stats_s["band"] += 1
        else:
            slow_s, index_s, tau_s_us, _ = guided(
                profile,
                tau_row,
                engine,
                s_lo,
                s_hi,
                prior_s,
                exclude=exclude,
                exclude_width=exclude_width,
                stats=stats_s,
            )
            if np.isfinite(slow_s):
                s_value = slow_s
                prior_s = slow_s

        if np.isfinite(p_value) and index_p >= 0:
            log_p[di] = p_value
            tau_p[di] = tau_p_us
            coh_p[di] = profile[index_p]
            peaks_p[di] = (p_value, tau_p_us, coh_p[di])

        if np.isfinite(s_value) and index_s >= 0:
            log_s[di] = s_value
            tau_s[di] = tau_s_us
            coh_s[di] = profile[index_s]
            peaks_s[di] = (s_value, tau_s_us, coh_s[di])

    logs = {
        "P": log_p,
        "S": log_s,
        "P_tau": tau_p,
        "S_tau": tau_s,
        "P_coh": coh_p,
        "S_coh": coh_s,
        "P_peaks": peaks_p,
        "S_peaks": peaks_s,
        "P_despiked": median_filter_nan(log_p),
        "S_despiked": median_filter_nan(log_s),
    }
    return logs, stats_p, stats_s
