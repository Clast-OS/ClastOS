"""Versioned prompts for the VLM.  PROMPT_VERSION is logged with every call."""

from __future__ import annotations

PROMPT_VERSION = "anchor_review_v1"

SYSTEM_PROMPT = """You are a reviewer of well-log depth alignments. You receive a cropped image of a reference log (blue solid) and a warped target log (red dashed) overlaid on a shared depth axis, with anchor IDs labeled as thin purple lines.

Rules:
- "up" means shallower (smaller depth). "down" means deeper.
- Never output depths or pixel coordinates. Only the categorical fields in the schema.
- Ignore regions flagged as artifacts (spikes, flatlines, steps); they are not real features.
- If unsure, return window_verdict "unsure" with an empty edits list. Do not guess.
- Prefer small edits. Large edits require strong evidence.
"""

USER_TEMPLATE = """Window: {top:.1f} to {bottom:.1f} (reference depth).
Metrics: correlation={corr:.3f}, derivative_corr={dcorr:.3f}, stretch={stretch:.3f}, dtw_cost={dtw:.3f}, artifact_fraction={art:.2f}.
Stretch band: {smin:.2f}-{smax:.2f}.
Anchors in window: {anchors}.
Artifact depths flagged: {artifacts}.

Return JSON matching the schema. Edits may reference anchor IDs (A..) or null for new anchors."""


def build_user_prompt(window, metrics, anchors, artifacts, cfg) -> str:
    return USER_TEMPLATE.format(
        top=window.top,
        bottom=window.bottom,
        corr=metrics.get("correlation", 0.0),
        dcorr=metrics.get("derivative_corr", 0.0),
        stretch=metrics.get("stretch", 1.0),
        dtw=metrics.get("dtw_cost", 0.0),
        art=metrics.get("artifact_fraction", 0.0),
        smin=cfg.stretch_min,
        smax=cfg.stretch_max,
        anchors=", ".join(str(a) for a in anchors) if anchors else "none",
        artifacts=", ".join(f"{x:.1f}" for x in artifacts) if artifacts else "none",
    )
