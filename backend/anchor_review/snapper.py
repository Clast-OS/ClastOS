"""Snapper: convert coarse VLM guidance into exact depths via bounded search."""

from __future__ import annotations

from typing import Any, List, Optional, Sequence

import numpy as np

from .config import ReviewConfig
from .schema import VLMEdit, VLMResponse
from .types import Suggestion
from .warp import make_warp, prepare_anchors, stretch_ratios


MAG_MULT = {"small": 1.0, "medium": 3.0, "large": 8.0}


def _anchors_list(anchors):
    out = []
    for a in anchors or []:
        if isinstance(a, dict):
            out.append(dict(a))
        else:
            out.append({"id": getattr(a, "id", None), "depth_ref": float(getattr(a, "depth_ref", getattr(a, "refDepth", 0.0))),
                        "depth_target": float(getattr(a, "depth_target", getattr(a, "tgtDepth", 0.0))),
                        "locked": bool(getattr(a, "locked", False))})
    return out


def _find_anchor(anchors, aid):
    for i, a in enumerate(anchors):
        if str(a.get("id")) == str(aid):
            return i
    return None


def snap_edits(
    response: VLMResponse,
    ref_depths: Sequence[float],
    ref_values: Sequence[float],
    tgt_depths: Sequence[float],
    tgt_values: Sequence[float],
    anchors: Sequence,
    cfg: ReviewConfig,
    window_top: float,
    window_bottom: float,
) -> List[Suggestion]:
    ref_depths = np.asarray(ref_depths, dtype=float)
    ref_values = np.asarray(ref_values, dtype=float)
    tgt_depths = np.asarray(tgt_depths, dtype=float)
    tgt_values = np.asarray(tgt_values, dtype=float)
    anchors = _anchors_list(anchors)
    base_radius = cfg.snap_radius
    half = cfg.window_size / 2.0
    suggestions: List[Suggestion] = []

    from .proposer_numeric import _score_window, _warp_series, _is_valid

    for edit in response.edits:
        mult = MAG_MULT.get(edit.magnitude or "small", 1.0)
        radius = base_radius * mult
        # direction restriction
        if edit.direction == "up":
            # shallower: search lower depths; allow small opposite side
            lo_side = -radius
            hi_side = radius * 0.2
        elif edit.direction == "down":
            lo_side = -radius * 0.2
            hi_side = radius
        else:
            lo_side = -radius
            hi_side = radius

        if edit.action == "move":
            idx = _find_anchor(anchors, edit.anchor)
            if idx is None:
                continue
            a = anchors[idx]
            if a.get("locked"):
                continue
            orig_tgt = a["depth_target"]
            best_tgt = orig_tgt
            best_score = None
            grid = np.arange(orig_tgt + lo_side, orig_tgt + hi_side + 1e-9, max(radius / 20.0, 0.1))
            for cand in grid:
                trial = [dict(x) for x in anchors]
                trial[idx]["depth_target"] = float(cand)
                if not _is_valid(trial, cfg):
                    continue
                warped = _warp_series(ref_depths, tgt_depths, tgt_values, trial)
                sc = _score_window(ref_depths, ref_values, warped, a["depth_ref"], half)
                if best_score is None or sc > best_score:
                    best_score = sc
                    best_tgt = float(cand)
            if best_score is None:
                continue
            warped0 = _warp_series(ref_depths, tgt_depths, tgt_values, anchors)
            before = _score_window(ref_depths, ref_values, warped0, a["depth_ref"], half)
            if best_score - before >= cfg.epsilon_improvement:
                suggestions.append(Suggestion(
                    action="move",
                    anchor_id=a["id"],
                    depth_ref=a["depth_ref"],
                    depth_target=best_tgt,
                    score_before=float(before),
                    score_after=float(best_score),
                    confidence={"low": 0.3, "medium": 0.6, "high": 0.9}.get(edit.confidence, 0.5),
                    rationale=edit.reason or "vlm-guided move",
                    source="vlm",
                ))

        elif edit.action == "add":
            # estimate ref location: window center (or could parse near_feature; keep simple)
            ref_loc = (window_top + window_bottom) / 2.0
            # try to find a strong feature near center
            inw = (ref_depths >= window_top) & (ref_depths <= window_bottom)
            if inw.any():
                # nearest local extremum to center
                seg_d = ref_depths[inw]
                seg_v = ref_values[inw]
                # find index closest to center
                ci = int(np.argmin(np.abs(seg_d - ref_loc)))
                # search small neighbourhood for peak/trough
                best_i = ci
                for j in range(max(0, ci - 5), min(len(seg_d), ci + 6)):
                    if (j > 0 and j < len(seg_d) - 1 and
                            ((seg_v[j] > seg_v[j - 1] and seg_v[j] > seg_v[j + 1]) or
                             (seg_v[j] < seg_v[j - 1] and seg_v[j] < seg_v[j + 1]))):
                        if abs(seg_d[j] - ref_loc) < abs(seg_d[best_i] - ref_loc):
                            best_i = j
                ref_loc = float(seg_d[best_i])
            # target estimate
            try:
                est_tgt = make_warp(_anchors_list(anchors) and [(a["depth_ref"], a["depth_target"]) for a in anchors])(ref_loc)
            except Exception:
                est_tgt = ref_loc
            best_tgt = est_tgt
            best_score = None
            grid = np.arange(est_tgt + lo_side, est_tgt + hi_side + 1e-9, max(radius / 20.0, 0.1))
            new_id = f"vlm-{len(anchors) + len(suggestions)}"
            for cand in grid:
                new_anchor = {"id": new_id, "depth_ref": float(ref_loc),
                              "depth_target": float(cand), "locked": False}
                trial = sorted(anchors + [new_anchor], key=lambda x: x["depth_ref"])
                if not _is_valid(trial, cfg):
                    continue
                warped = _warp_series(ref_depths, tgt_depths, tgt_values, trial)
                sc = _score_window(ref_depths, ref_values, warped, ref_loc, half / 2.0)
                if best_score is None or sc > best_score:
                    best_score = sc
                    best_tgt = float(cand)
            if best_score is None:
                continue
            warped0 = _warp_series(ref_depths, tgt_depths, tgt_values, anchors)
            before = _score_window(ref_depths, ref_values, warped0, ref_loc, half / 2.0)
            if best_score - before >= cfg.epsilon_improvement:
                suggestions.append(Suggestion(
                    action="add",
                    anchor_id=new_id,
                    depth_ref=float(ref_loc),
                    depth_target=float(best_tgt),
                    score_before=float(before),
                    score_after=float(best_score),
                    confidence={"low": 0.3, "medium": 0.6, "high": 0.9}.get(edit.confidence, 0.5),
                    rationale=edit.reason or "vlm-guided add",
                    source="vlm",
                ))

        elif edit.action == "remove":
            idx = _find_anchor(anchors, edit.anchor)
            if idx is None:
                continue
            a = anchors[idx]
            if a.get("locked"):
                continue
            trial = [x for x in anchors if x["id"] != a["id"]]
            if not _is_valid(trial, cfg):
                continue
            warped0 = _warp_series(ref_depths, tgt_depths, tgt_values, anchors)
            warped1 = _warp_series(ref_depths, tgt_depths, tgt_values, trial)
            before = _score_window(ref_depths, ref_values, warped0, a["depth_ref"], half)
            after = _score_window(ref_depths, ref_values, warped1, a["depth_ref"], half)
            if after >= before - cfg.epsilon_improvement:
                suggestions.append(Suggestion(
                    action="remove",
                    anchor_id=a["id"],
                    depth_ref=a["depth_ref"],
                    depth_target=a["depth_target"],
                    score_before=float(before),
                    score_after=float(after),
                    confidence={"low": 0.3, "medium": 0.6, "high": 0.9}.get(edit.confidence, 0.5),
                    rationale=edit.reason or "vlm-guided remove",
                    source="vlm",
                ))

    return suggestions
