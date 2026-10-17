"""Warp helpers for anchor review.

Re-uses the authoritative implementation in ``petrophysics.depth_align`` so
there is a single source of truth (the TS twin in
``src/renderer/features/depth-align/warp.ts`` mirrors it).  This module adds
small convenience helpers (callable factory, stretch ratios) used by the
critic and proposer.
"""

from __future__ import annotations

from typing import Callable, Iterable, Sequence

import numpy as np

from petrophysics.depth_align import (
    map_ref_to_target_depth,
    prepare_anchors,
    warp_to_reference,
)

__all__ = [
    "make_warp",
    "prepare_anchors",
    "stretch_ratios",
    "warp_to_reference",
]


def make_warp(anchors: Iterable[Sequence[float]]) -> Callable[[float], float]:
    """Return a monotone piecewise-linear mapping ref_depth -> target_depth."""
    prepared = prepare_anchors(anchors)

    def _fn(ref_depth: float) -> float:
        return float(map_ref_to_target_depth(float(ref_depth), prepared))

    return _fn


def stretch_ratios(anchors: Iterable[Sequence[float]]) -> list[float]:
    """Per-interval stretch ratio d(target)/d(ref) between consecutive anchors."""
    prepared = prepare_anchors(anchors)
    refs = prepared[:, 0]
    tgts = prepared[:, 1]
    out: list[float] = []
    for i in range(len(prepared) - 1):
        dr = float(refs[i + 1] - refs[i])
        dt = float(tgts[i + 1] - tgts[i])
        out.append(dt / dr if dr != 0.0 else float("inf"))
    return out
