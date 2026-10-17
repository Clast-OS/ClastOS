"""Numeric proposer: a strong baseline that already saves user time.

Pure computation.  Produces ``Suggestion`` objects (move/add/remove) with
score_before/score_after.  Never moves locked anchors; never breaks
monotonicity or the stretch band.
"""

from __future__ import annotations

import itertools
from typing import Any, List, Optional, Sequence

import numpy as np

from .config import ReviewConfig
from .critic import critic as run_critic
from .types import Anchor, Suggestion, Window
from .warp import make_warp, prepare_anchors, stretch_ratios, warp_to_reference


def _to_anchors(anchors: Sequence) -> List[dict]:
    out: List[dict] = []
    for a in anchors or []:
        if isinstance(a, Anchor):
            out.append({"id": a.id, "depth_ref": float(a.depth_ref),
                        "depth_target": float(a.depth_target), "locked": bool(a.locked),
                        "source": a.source})
        elif isinstance(a, dict):
            r = a.get("depth_ref", a.get("refDepth", a.get("ref_depth")))
            t = a.get("depth_target", a.get("tgtDepth", a.get("tgt_depth")))
            out.append({"id": a.get("id", f"a{len(out)}"),
                        "depth_ref": float(r), "depth_target": float(t),
                        "locked": bool(a.get("locked", False)),
                        "source": a.get("source", "dtw")})
        else:
            r = getattr(a, "depth_ref", getattr(a, "refDepth", None))
            t = getattr(a, "depth_target", getattr(a, "tgtDepth", None))
            out.append({"id": getattr(a, "id", f"a{len(out)}"),
                        "depth_ref": float(r), "depth_target": float(t),
                        "locked": bool(getattr(a, "locked", False)),
                        "source": getattr(a, "source", "dtw")})
    return out


def _pairs(anchors: List[dict]):
    return [(a["depth_ref"], a["depth_target"]) for a in anchors]


def _is_valid(anchors: List[dict], cfg: ReviewConfig) -> bool:
    try:
        arr = prepare_anchors(_pairs(anchors))
    except ValueError:
        return False
    # stretch band
    try:
        for r in stretch_ratios(_pairs(anchors)):
            if r < cfg.stretch_min or r > cfg.stretch_max:
                return False
    except Exception:
        return False
    return True


def _local_corr(ref_depths, ref_values, tgt_values_warped, center, half, cfg):
    lo = center - half
    hi = center + half
    mask = (ref_depths >= lo) & (ref_depths <= hi)
    rv = ref_values[mask]
    tv = tgt_values_warped[mask]
    m = np.isfinite(rv) & np.isfinite(tv)
    if m.sum() < cfg.min_window_points:
        return 0.0
    x = rv[m] - np.mean(rv[m])
    y = tv[m] - np.mean(tv[m])
    den = np.sqrt(np.sum(x * x) * np.sum(y * y))
    if den == 0:
        return 0.0
    return float(np.sum(x * y) / den)


def _warp_series(ref_depths, tgt_depths, tgt_values, anchors):
    try:
        w = warp_to_reference(ref_depths.tolist() if hasattr(ref_depths, "tolist") else list(ref_depths),
                              tgt_depths.tolist() if hasattr(tgt_depths, "tolist") else list(tgt_depths),
                              tgt_values.tolist() if hasattr(tgt_values, "tolist") else list(tgt_values),
                              _pairs(anchors))
        return np.asarray(w, dtype=float)
    except Exception:
        return np.full(np.asarray(ref_depths).shape, np.nan)


def _score_window(ref_depths, ref_values, warped, center, half):
    lo = center - half
    hi = center + half
    mask = (ref_depths >= lo) & (ref_depths <= hi)
    rv = ref_values[mask]
    tv = warped[mask]
    m = np.isfinite(rv) & np.isfinite(tv)
    if m.sum() < 4:
        return 0.0
    x = rv[m] - np.mean(rv[m])
    y = tv[m] - np.mean(tv[m])
    den = np.sqrt(np.sum(x * x) * np.sum(y * y))
    if den == 0:
        return 0.0
    return float(np.sum(x * y) / den)


def _peaks(ref_depths, ref_values, prominence_factor=0.5):
    """Return (depth, value) of local peaks and troughs with basic prominence."""
    out = []
    if ref_values.size < 3:
        return out
    std = np.nanstd(ref_values) if np.isfinite(ref_values).any() else 0.0
    prom = max(std * prominence_factor, 1e-9)
    for i in range(1, ref_values.size - 1):
        if not (np.isfinite(ref_values[i - 1]) and np.isfinite(ref_values[i]) and np.isfinite(ref_values[i + 1])):
            continue
        is_peak = ref_values[i] > ref_values[i - 1] and ref_values[i] > ref_values[i + 1]
        is_trough = ref_values[i] < ref_values[i - 1] and ref_values[i] < ref_values[i + 1]
        if not (is_peak or is_trough):
            continue
        # prominence check
        left_min = np.nanmin(ref_values[max(0, i - 5):i + 1])
        right_min = np.nanmin(ref_values[i:min(ref_values.size, i + 6)])
        if is_peak:
            p = ref_values[i] - max(left_min, right_min)
        else:
            p = min(left_min, right_min) - ref_values[i]
        if p >= prom:
            out.append((float(ref_depths[i]), float(ref_values[i]), "peak" if is_peak else "trough"))
    return out


def propose(
    ref_depths: Sequence[float],
    ref_values: Sequence[float],
    tgt_depths: Sequence[float],
    tgt_values: Sequence[float],
    anchors: Sequence,
    cfg: ReviewConfig,
) -> List[Suggestion]:
    ref_depths = np.asarray(ref_depths, dtype=float)
    ref_values = np.asarray(ref_values, dtype=float)
    tgt_depths = np.asarray(tgt_depths, dtype=float)
    tgt_values = np.asarray(tgt_values, dtype=float)
    anchors = _to_anchors(anchors)

    suggestions: List[Suggestion] = []
    half = cfg.window_size / 2.0

    # baseline score per anchor (local corr)
    def baseline_score(anchor_list):
        warped = _warp_series(ref_depths, tgt_depths, tgt_values, anchor_list)
        # overall mean corr over windows
        wins = run_critic(ref_depths.tolist(), ref_values.tolist(),
                          tgt_depths.tolist(), tgt_values.tolist(), anchor_list, cfg)
        if not wins:
            return 0.0
        return float(np.mean([w.correlation for w in wins]))

    base_score = baseline_score(anchors)

    # --- Refinement (move) ---
    for i, a in enumerate(anchors):
        if a.get("locked"):
            continue
        # candidate tgt depths
        best_tgt = a["depth_target"]
        best_score = None
        # coarse grid
        grid = np.arange(a["depth_target"] - cfg.snap_radius,
                         a["depth_target"] + cfg.snap_radius + 1e-9,
                         max(cfg.snap_radius / 10.0, 0.1))
        for cand in grid:
            trial = [dict(x) for x in anchors]
            trial[i]["depth_target"] = float(cand)
            if not _is_valid(trial, cfg):
                continue
            warped = _warp_series(ref_depths, tgt_depths, tgt_values, trial)
            sc = _score_window(ref_depths, ref_values, warped, a["depth_ref"], half)
            if best_score is None or sc > best_score:
                best_score = sc
                best_tgt = float(cand)
        # fine parabolic refinement around best
        # (simple: try +/- small step)
        for step in (cfg.snap_radius / 40.0, cfg.snap_radius / 200.0):
            for cand in (best_tgt - step, best_tgt + step):
                trial = [dict(x) for x in anchors]
                trial[i]["depth_target"] = float(cand)
                if not _is_valid(trial, cfg):
                    continue
                warped = _warp_series(ref_depths, tgt_depths, tgt_values, trial)
                sc = _score_window(ref_depths, ref_values, warped, a["depth_ref"], half)
                if best_score is None or sc > best_score + 1e-12:
                    best_score = sc
                    best_tgt = float(cand)
        if best_score is None:
            continue
        before = _score_window(ref_depths, ref_values,
                               _warp_series(ref_depths, tgt_depths, tgt_values, anchors),
                               a["depth_ref"], half)
        if best_tgt != a["depth_target"] and (best_score - before) >= cfg.epsilon_improvement:
            trial = [dict(x) for x in anchors]
            trial[i]["depth_target"] = best_tgt
            after_score = baseline_score(trial)
            if after_score >= base_score - 1e-12:
                suggestions.append(Suggestion(
                    action="move",
                    anchor_id=a["id"],
                    depth_ref=a["depth_ref"],
                    depth_target=best_tgt,
                    score_before=float(before),
                    score_after=float(best_score),
                    confidence=min(1.0, (best_score - before) / 0.1 + 0.5),
                    rationale="numeric refinement of target depth",
                    source="numeric",
                ))

    # --- Insertion ---
    windows = run_critic(ref_depths.tolist(), ref_values.tolist(),
                         tgt_depths.tolist(), tgt_values.tolist(), anchors, cfg)
    # high badness windows: top quartile
    if windows:
        threshold = np.quantile([w.badness for w in windows], 0.75)
        bad_windows = [w for w in windows if w.badness >= threshold]
    else:
        bad_windows = []
    existing_ids = {a["id"] for a in anchors}
    counter = itertools.count(len(anchors))
    for w in bad_windows:
        lo, hi = w.window.top, w.window.bottom
        # features in this window
        inw = (ref_depths >= lo) & (ref_depths <= hi)
        feats = _peaks(ref_depths[inw], ref_values[inw])
        # map back depths
        for fdepth, fval, fkind in feats:
            # candidate target depth: warp estimate +/- snap
            try:
                warp_fn = make_warp(_pairs(anchors))
                est_tgt = warp_fn(fdepth)
            except Exception:
                est_tgt = fdepth
            best_tgt = est_tgt
            best_score = None
            for cand in np.arange(est_tgt - cfg.snap_radius, est_tgt + cfg.snap_radius + 1e-9,
                                  max(cfg.snap_radius / 8.0, 0.25)):
                # build trial anchor list with new anchor inserted
                new_anchor = {"id": f"auto-{next(counter)}", "depth_ref": float(fdepth),
                              "depth_target": float(cand), "locked": False, "source": "auto"}
                trial = sorted(anchors + [new_anchor], key=lambda x: x["depth_ref"])
                if not _is_valid(trial, cfg):
                    continue
                warped = _warp_series(ref_depths, tgt_depths, tgt_values, trial)
                sc = _score_window(ref_depths, ref_values, warped, fdepth, half / 2.0)
                if best_score is None or sc > best_score:
                    best_score = sc
                    best_tgt = float(cand)
            if best_score is None:
                continue
            # baseline local score without new anchor
            warped0 = _warp_series(ref_depths, tgt_depths, tgt_values, anchors)
            before = _score_window(ref_depths, ref_values, warped0, fdepth, half / 2.0)
            if best_score - before >= cfg.epsilon_improvement:
                new_id = f"auto-{len(anchors) + len(suggestions)}"
                suggestions.append(Suggestion(
                    action="add",
                    anchor_id=new_id,
                    depth_ref=float(fdepth),
                    depth_target=float(best_tgt),
                    score_before=float(before),
                    score_after=float(best_score),
                    confidence=0.6,
                    rationale=f"numeric insertion at reference {fkind}",
                    source="numeric",
                ))

    # --- Removal ---
    if len(anchors) >= 3:
        for i, a in enumerate(anchors):
            if a.get("locked"):
                continue
            if i == 0 or i == len(anchors) - 1:
                continue
            trial = [dict(x) for x in anchors if x["id"] != a["id"]]
            if not _is_valid(trial, cfg):
                continue
            # local score around removed anchor's neighbours
            warped0 = _warp_series(ref_depths, tgt_depths, tgt_values, anchors)
            warped1 = _warp_series(ref_depths, tgt_depths, tgt_values, trial)
            before = _score_window(ref_depths, ref_values, warped0, a["depth_ref"], half)
            after = _score_window(ref_depths, ref_values, warped1, a["depth_ref"], half)
            # removal acceptable if no score drop beyond tolerance
            if after >= before - cfg.epsilon_improvement:
                # check stretch neighbour plausible
                try:
                    ratios = stretch_ratios(_pairs(trial))
                    ok = all(cfg.stretch_min <= r <= cfg.stretch_max for r in ratios)
                except Exception:
                    ok = False
                if ok:
                    suggestions.append(Suggestion(
                        action="remove",
                        anchor_id=a["id"],
                        depth_ref=a["depth_ref"],
                        depth_target=a["depth_target"],
                        score_before=float(before),
                        score_after=float(after),
                        confidence=0.5,
                        rationale="anchor removal does not reduce local score",
                        source="numeric",
                    ))

    # de-dup by (action, anchor_id, rounded depths)
    seen = set()
    uniq: List[Suggestion] = []
    for s in suggestions:
        key = (s.action, s.anchor_id, round(s.depth_ref, 3), round(s.depth_target, 3))
        if key in seen:
            continue
        seen.add(key)
        uniq.append(s)

    # cap
    uniq.sort(key=lambda s: s.improvement(), reverse=True)
    return uniq[: cfg.max_suggestions]
