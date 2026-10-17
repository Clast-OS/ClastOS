"""Numeric critic for depth alignment.

Pure computation: no FastAPI, no database, no project IO.  Returns a ranked
list of windows (reference-depth intervals) with per-metric breakdowns and a
single combined badness score.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import List, Optional, Sequence

import numpy as np

from .config import ReviewConfig
from .types import Window
from .warp import make_warp, stretch_ratios


@dataclass
class WindowMetrics:
    window: Window
    n_points: int
    correlation: float
    derivative_corr: float
    stretch: float
    stretch_deviation: float
    dtw_cost: float
    gap_length: float
    feature_density: int
    artifact_fraction: float
    badness: float
    interval_index: Optional[int] = None


@dataclass
class ArtifactMask:
    mask: np.ndarray  # True where artifact suspected
    reasons: List[str] = field(default_factory=list)


def artifact_mask(depths: np.ndarray, values: np.ndarray, cfg: ReviewConfig) -> ArtifactMask:
    """Flag depths likely to be tool/borehole artifacts."""
    n = values.size
    mask = np.zeros(n, dtype=bool)
    if n == 0:
        return ArtifactMask(mask=mask)
    v = values.astype(float).copy()
    # NaNs are not artifacts per se; ignore them for spike detection
    finite = np.isfinite(v)
    # extreme spikes via robust z on first differences
    if n >= 3:
        d = np.diff(v)
        med = np.nanmedian(d[finite[1:] & finite[:-1]]) if np.any(finite[1:] & finite[:-1]) else 0.0
        mad = np.nanmedian(np.abs(d - med)) if d.size else 0.0
        scale = 1.4826 * mad if mad > 0 else (np.nanstd(d) if d.size else 1.0)
        if not np.isfinite(scale) or scale == 0:
            scale = 1.0
        z = np.abs(d - med) / scale
        spike_idx = np.where(z > cfg.spike_z)[0] + 1
        mask[spike_idx] = True
    # flatlines: runs of (near) identical values
    if n >= cfg.flatline_min_run:
        run_start = 0
        for i in range(1, n + 1):
            same = i < n and finite[i] and finite[i - 1] and abs(v[i] - v[i - 1]) < 1e-9
            if not same:
                if i - run_start >= cfg.flatline_min_run:
                    mask[run_start:i] = True
                run_start = i
    # steps: large jumps relative to local std
    if n >= 5:
        dv = np.abs(np.diff(v))
        thr = np.nanmedian(dv) + 4 * (np.nanstd(dv) if dv.size else 0.0)
        if np.isfinite(thr):
            step_idx = np.where(dv > thr)[0] + 1
            mask[step_idx] = True
    return ArtifactMask(mask=mask)


def _pearson(a: np.ndarray, b: np.ndarray) -> float:
    a = np.asarray(a, dtype=float)
    b = np.asarray(b, dtype=float)
    m = np.isfinite(a) & np.isfinite(b)
    if m.sum() < 3:
        return 0.0
    x = a[m] - np.mean(a[m])
    y = b[m] - np.mean(b[m])
    denom = np.sqrt(np.sum(x * x) * np.sum(y * y))
    if denom == 0:
        return 0.0
    return float(np.sum(x * y) / denom)


def _smooth(x: np.ndarray, w: int) -> np.ndarray:
    if w <= 1 or x.size < w:
        return x
    k = np.ones(w) / w
    return np.convolve(x, k, mode="same")


def _count_features(ref: np.ndarray) -> int:
    """Count peaks + troughs via sign changes of first difference."""
    if ref.size < 3:
        return 0
    d = np.diff(ref)
    # sign with zeros treated as previous
    s = np.sign(d)
    # forward-fill zeros
    for i in range(1, s.size):
        if s[i] == 0:
            s[i] = s[i - 1]
    changes = np.where(s[1:] * s[:-1] < 0)[0]
    return int(changes.size)


def _dtw_cost(a: np.ndarray, b: np.ndarray) -> float:
    """Simple (non-Sakoe) DTW on z-normalised series, cost normalised by length."""
    a = np.asarray(a, dtype=float)
    b = np.asarray(b, dtype=float)
    m = np.isfinite(a) & np.isfinite(b)
    if m.sum() < 3:
        return 1.0
    x = a[m]
    y = b[m]
    # z-normalise
    xs = (x - np.mean(x)) / (np.std(x) + 1e-9)
    ys = (y - np.mean(y)) / (np.std(y) + 1e-9)
    n, mm = xs.size, ys.size
    # band-constrained DTW
    band = max(1, abs(n - mm) + 2)
    INF = float("inf")
    D = np.full((n + 1, mm + 1), INF)
    D[0, 0] = 0.0
    for i in range(1, n + 1):
        jlo = max(1, i - band)
        jhi = min(mm, i + band)
        for j in range(jlo, jhi + 1):
            cost = (xs[i - 1] - ys[j - 1]) ** 2
            D[i, j] = cost + min(D[i - 1, j], D[i, j - 1], D[i - 1, j - 1])
    if not np.isfinite(D[n, mm]):
        return 1.0
    return float(np.sqrt(D[n, mm]) / max(n, mm))


def _window_for(ref_depths, ref_values, tgt_values_warped, lo, hi, cfg, anchor_stretch, interval_index):
    mask = (ref_depths >= lo) & (ref_depths <= hi)
    rd = ref_depths[mask]
    rv = ref_values[mask]
    tv = tgt_values_warped[mask]
    if rd.size < cfg.min_window_points:
        return None
    am = artifact_mask(rd, rv, cfg)
    # down-weight: zero out artifact points in correlation inputs
    rv_eff = rv.copy()
    tv_eff = tv.copy()
    rv_eff[am.mask] = np.nan
    tv_eff[am.mask] = np.nan

    corr = _pearson(rv_eff, tv_eff)
    # derivative correlation on finite, non-artifact
    drv = np.diff(rv_eff)
    dtv = np.diff(tv_eff)
    drv_s = _smooth(np.where(np.isfinite(drv), drv, 0.0), cfg.coarse_smooth_window)
    dtv_s = _smooth(np.where(np.isfinite(dtv), dtv, 0.0), cfg.coarse_smooth_window)
    # keep only positions where both finite
    fm = np.isfinite(drv) & np.isfinite(dtv)
    dcorr = _pearson(drv_s[fm] if fm.any() else drv_s, dtv_s[fm] if fm.any() else dtv_s)
    if not fm.any():
        dcorr = 0.0

    stretch = float(anchor_stretch) if anchor_stretch is not None else 1.0
    stretch_dev = abs(stretch - 1.0)
    # clamp stretch deviation contribution by band
    if stretch < cfg.stretch_min or stretch > cfg.stretch_max:
        stretch_dev = max(stretch_dev, 1.0)

    dtw = _dtw_cost(rv, tv)
    gap_length = float(hi - lo)
    feat_density = _count_features(rv)

    artifact_fraction = float(am.mask.mean()) if am.mask.size else 0.0

    # badness: higher = worse
    w = cfg
    badness = (
        w.weight_correlation * (1.0 - max(corr, -1.0)) / 2.0
        + w.weight_derivative_corr * (1.0 - max(dcorr, -1.0)) / 2.0
        + w.weight_stretch * min(stretch_dev, 2.0) / 2.0
        + w.weight_dtw_cost * min(dtw, 1.0)
        + w.weight_density * (1.0 / (1.0 + feat_density))
        + 0.1 * artifact_fraction
    )
    return WindowMetrics(
        window=Window(top=float(lo), bottom=float(hi)),
        n_points=int(rd.size),
        correlation=float(corr),
        derivative_corr=float(dcorr),
        stretch=float(stretch),
        stretch_deviation=float(stretch_dev),
        dtw_cost=float(dtw),
        gap_length=gap_length,
        feature_density=int(feat_density),
        artifact_fraction=artifact_fraction,
        badness=float(badness),
        interval_index=interval_index,
    )


def critic(
    ref_depths: Sequence[float],
    ref_values: Sequence[float],
    tgt_depths: Sequence[float],
    tgt_values: Sequence[float],
    anchors: Sequence,
    cfg: ReviewConfig,
) -> List[WindowMetrics]:
    """Rank reference-depth windows by badness (worst first)."""
    ref_depths = np.asarray(ref_depths, dtype=float)
    ref_values = np.asarray(ref_values, dtype=float)
    tgt_depths = np.asarray(tgt_depths, dtype=float)
    tgt_values = np.asarray(tgt_values, dtype=float)

    if ref_depths.size == 0:
        return []

    # normalise anchors to (ref, tgt) pairs
    pairs = []
    for a in anchors or []:
        if isinstance(a, dict):
            r = a.get("depth_ref", a.get("refDepth", a.get("ref_depth")))
            t = a.get("depth_target", a.get("tgtDepth", a.get("tgt_depth")))
        else:
            r = getattr(a, "depth_ref", None)
            t = getattr(a, "depth_target", None)
            if r is None:
                r = getattr(a, "refDepth", None)
            if t is None:
                t = getattr(a, "tgtDepth", None)
        if r is None or t is None:
            continue
        pairs.append((float(r), float(t)))

    warp_fn = make_warp(pairs) if len(pairs) >= 1 else (lambda x: float(x))
    # warped target resampled onto ref grid
    from petrophysics.depth_align import warp_to_reference as _wtr

    try:
        warped = _wtr(ref_depths.tolist(), tgt_depths.tolist(), tgt_values.tolist(), pairs)
        warped = np.asarray(warped, dtype=float)
    except Exception:
        warped = np.full(ref_depths.shape, np.nan)

    # per-window stretch: map window center to nearest anchor interval
    try:
        sr = stretch_ratios(pairs) if len(pairs) >= 2 else []
    except Exception:
        sr = []

    def stretch_for_center(center: float) -> (float, Optional[int]):
        if len(pairs) < 2:
            return 1.0, None
        # find interval index
        refs = [p[0] for p in pairs]
        for i in range(len(refs) - 1):
            if refs[i] <= center <= refs[i + 1]:
                return (sr[i] if i < len(sr) else 1.0), i
        # outside: nearest end
        if center < refs[0]:
            return (sr[0] if sr else 1.0), 0
        return (sr[-1] if sr else 1.0), len(refs) - 2

    # sliding windows
    top = float(ref_depths.min())
    bottom = float(ref_depths.max())
    size = float(cfg.window_size)
    step = size * (1.0 - cfg.window_overlap)
    if step <= 0:
        step = size
    results: List[WindowMetrics] = []
    lo = top
    while lo < bottom:
        hi = min(lo + size, bottom)
        if hi - lo < (size * 0.25):
            break
        center = (lo + hi) / 2.0
        st, idx = stretch_for_center(center)
        m = _window_for(ref_depths, ref_values, warped, lo, hi, cfg, st, idx)
        if m is not None:
            results.append(m)
        lo += step
        if lo >= bottom:
            break

    results.sort(key=lambda x: x.badness, reverse=True)
    return results
