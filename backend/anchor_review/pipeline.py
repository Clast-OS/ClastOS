"""Top-level review pipeline."""

from __future__ import annotations

from typing import Any, List, Optional, Sequence

import numpy as np

from .config import ReviewConfig
from .critic import critic as run_critic
from .proposer_numeric import propose as propose_numeric
from .render import render_window
from .schema import safe_parse
from .snapper import snap_edits
from .types import Anchor, Suggestion, Window
from .vlm_client import VLMClient, make_client
from .warp import prepare_anchors


def _to_anchor_list(anchors):
    out = []
    for a in anchors or []:
        if isinstance(a, Anchor):
            out.append({"id": a.id, "depth_ref": float(a.depth_ref),
                        "depth_target": float(a.depth_target), "locked": a.locked,
                        "source": a.source})
        elif isinstance(a, dict):
            r = a.get("depth_ref", a.get("refDepth", a.get("ref_depth")))
            t = a.get("depth_target", a.get("tgtDepth", a.get("tgt_depth")))
            out.append({"id": a.get("id"), "depth_ref": float(r), "depth_target": float(t),
                        "locked": bool(a.get("locked", False)),
                        "source": a.get("source", "dtw")})
        else:
            r = getattr(a, "depth_ref", getattr(a, "refDepth", None))
            t = getattr(a, "depth_target", getattr(a, "tgtDepth", None))
            out.append({"id": getattr(a, "id", None), "depth_ref": float(r),
                        "depth_target": float(t),
                        "locked": bool(getattr(a, "locked", False)),
                        "source": getattr(a, "source", "dtw")})
    # ensure ids
    for i, a in enumerate(out):
        if not a["id"]:
            a["id"] = f"a{i}"
    return out


def _apply_suggestion(anchor_list, s: Suggestion):
    """Return a new anchor list if valid, else None."""
    anchors = [dict(a) for a in anchor_list]
    if s.action == "move":
        for a in anchors:
            if a["id"] == s.anchor_id:
                a["depth_target"] = float(s.depth_target)
                # optionally update ref depth too
                a["depth_ref"] = float(s.depth_ref) if s.depth_ref != a["depth_ref"] else a["depth_ref"]
                # keep ref as original unless suggestion specifies; here keep original ref for move? 
                # We set ref_depth from suggestion to allow ref moves.
                a["depth_ref"] = float(s.depth_ref)
        # Actually for move we keep ref_depth original; revert if changed above incorrectly:
    # Redo cleanly:
    anchors = [dict(a) for a in anchor_list]
    if s.action == "move":
        for a in anchors:
            if a["id"] == s.anchor_id:
                a["depth_target"] = float(s.depth_target)
                # keep ref_depth as-is (suggestion.depth_ref is the anchor's ref)
                a["depth_ref"] = float(s.depth_ref) if s.depth_ref is not None else a["depth_ref"]
    elif s.action == "add":
        anchors.append({"id": s.anchor_id or f"auto-{len(anchors)}",
                        "depth_ref": float(s.depth_ref),
                        "depth_target": float(s.depth_target),
                        "locked": False, "source": "auto"})
    elif s.action == "remove":
        anchors = [a for a in anchors if a["id"] != s.anchor_id]
    # sort by ref
    anchors.sort(key=lambda x: x["depth_ref"])
    # validate monotonicity
    try:
        prepare_anchors([(a["depth_ref"], a["depth_target"]) for a in anchors])
    except Exception:
        return None
    return anchors


def _local_mean_corr(ref_depths, ref_values, tgt_depths, tgt_values, anchors, cfg):
    from .proposer_numeric import _warp_series
    from .critic import critic as run_critic

    wins = run_critic(ref_depths if isinstance(ref_depths, list) else list(ref_depths),
                      ref_values if isinstance(ref_values, list) else list(ref_values),
                      tgt_depths if isinstance(tgt_depths, list) else list(tgt_depths),
                      tgt_values if isinstance(tgt_values, list) else list(tgt_values),
                      anchors, cfg)
    if not wins:
        return 0.0
    return float(np.mean([w.correlation for w in wins]))


def _gate(s, anchor_list, ref_depths, ref_values, tgt_depths, tgt_values, cfg):
    """Apply suggestion to a copy and re-score; return True if it passes."""
    new_list = _apply_suggestion(anchor_list, s)
    if new_list is None:
        return False
    # check monotonicity already in _apply; check stretch band
    from .warp import stretch_ratios

    try:
        for r in stretch_ratios([(a["depth_ref"], a["depth_target"]) for a in new_list]):
            if r < cfg.stretch_min or r > cfg.stretch_max:
                return False
    except Exception:
        return False
    # score improvement
    before = _local_mean_corr(ref_depths, ref_values, tgt_depths, tgt_values, anchor_list, cfg)
    after = _local_mean_corr(ref_depths, ref_values, tgt_depths, tgt_values, new_list, cfg)
    if after - before < cfg.epsilon_improvement:
        return False
    # neighbor tolerance: ensure no neighboring window drops too much
    # (simplified: check overall score not worse beyond tolerance)
    if before - after > cfg.neighbor_tolerance:
        return False
    return True


def _fresh_suggestion_id(used_ids: set[str]) -> str:
    """Smallest unused ``auto-<n>`` id for an accepted add suggestion."""
    index = len(used_ids)
    while f"auto-{index}" in used_ids:
        index += 1
    return f"auto-{index}"


def review(
    ref_depths,
    ref_values,
    tgt_depths,
    tgt_values,
    anchors,
    cfg: Optional[ReviewConfig] = None,
    vlm_client: Optional[VLMClient] = None,
):
    cfg = cfg or ReviewConfig()
    if vlm_client is None:
        vlm_client = make_client(cfg)

    ref_depths = list(ref_depths)
    ref_values = list(ref_values)
    tgt_depths = list(tgt_depths)
    tgt_values = list(tgt_values)
    anchor_list = _to_anchor_list(anchors)

    all_suggestions: List[Suggestion] = []

    for _round in range(cfg.max_iterations):
        round_suggestions: List[Suggestion] = []

        # 1. numeric proposer
        try:
            ns = propose_numeric(ref_depths, ref_values, tgt_depths, tgt_values, anchor_list, cfg)
            round_suggestions.extend(ns)
        except Exception:
            pass

        # 2. VLM on worst N windows
        if cfg.vlm_enabled:
            try:
                windows = run_critic(ref_depths, ref_values, tgt_depths, tgt_values, anchor_list, cfg)
            except Exception:
                windows = []
            n_vlm = min(cfg.vlm_max_calls_per_run, len(windows))
            for w in windows[:n_vlm]:
                try:
                    from .warp import warp_to_reference

                    warped = warp_to_reference(ref_depths, tgt_depths, tgt_values,
                                             [(a["depth_ref"], a["depth_target"]) for a in anchor_list])
                    img = render_window(ref_depths, ref_values, list(warped), anchor_list,
                                        Window(top=w.window.top, bottom=w.window.bottom), cfg)
                    metrics = {
                        "correlation": w.correlation,
                        "derivative_corr": w.derivative_corr,
                        "stretch": w.stretch,
                        "dtw_cost": w.dtw_cost,
                        "artifact_fraction": w.artifact_fraction,
                    }
                    from .prompts import build_user_prompt

                    prompt = build_user_prompt(w.window, metrics,
                                             [a["id"] for a in anchor_list
                                              if w.window.top <= a["depth_ref"] <= w.window.bottom],
                                             [], cfg)
                    raw = vlm_client.infer([img], prompt)
                    parsed = safe_parse(raw)
                    if parsed is None:
                        continue
                    snapped = snap_edits(parsed, ref_depths, ref_values, tgt_depths, tgt_values,
                                        anchor_list, cfg, w.window.top, w.window.bottom)
                    round_suggestions.extend(snapped)
                except Exception:
                    continue

        # 3. merge + dedup
        seen = set()
        merged: List[Suggestion] = []
        for s in sorted(round_suggestions, key=lambda x: x.improvement(), reverse=True):
            key = (s.action, s.anchor_id, round(s.depth_ref, 3), round(s.depth_target, 3))
            if key in seen:
                continue
            seen.add(key)
            merged.append(s)

        # 4. gate
        accepted: List[Suggestion] = []
        for s in merged:
            # Adds must carry an id that is unique across the whole run: the
            # renderer keys anchor handles by id, and the proposers mint
            # ``auto-<n>`` from the current anchor count, which can collide
            # with a previous round's accepted add (e.g. after removals).
            if s.action == "add":
                used_ids = {a["id"] for a in anchor_list}
                if not s.anchor_id or s.anchor_id in used_ids:
                    s.anchor_id = _fresh_suggestion_id(used_ids)
            if _gate(s, anchor_list, ref_depths, ref_values, tgt_depths, tgt_values, cfg):
                accepted.append(s)
                # apply to anchor_list for subsequent suggestions in this round
                new_list = _apply_suggestion(anchor_list, s)
                if new_list is not None:
                    anchor_list = new_list

        all_suggestions.extend(accepted)
        if not accepted:
            break

    all_suggestions.sort(key=lambda s: s.improvement(), reverse=True)
    return all_suggestions[: cfg.max_suggestions]
