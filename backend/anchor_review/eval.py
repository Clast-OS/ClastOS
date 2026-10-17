"""Evaluation harness: synthetic perturbation benchmarks."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

import numpy as np

from .config import ReviewConfig
from .pipeline import review as run_review
from .proposer_numeric import propose as propose_numeric


def perturb_anchors(anchors, severity: float, seed: int = 0):
    """Apply random smooth perturbations to anchors (shift, delete, outlier)."""
    rng = np.random.default_rng(seed)
    out = [dict(a) for a in anchors]
    # shift
    for a in out:
        a["depth_ref"] = float(a["depth_ref"] + rng.normal(0, severity))
        a["depth_target"] = float(a["depth_target"] + rng.normal(0, severity))
    # delete a random anchor (if more than 2)
    if len(out) > 2 and rng.random() < 0.3:
        del out[int(rng.integers(0, len(out)))]
    # add an outlier anchor
    if rng.random() < 0.2 and out:
        base = out[0]
        out.append({"id": "outlier", "depth_ref": float(base["depth_ref"] + 50),
                    "depth_target": float(base["depth_target"] + 50), "locked": False,
                    "source": "auto"})
    # sort
    out.sort(key=lambda x: x["depth_ref"])
    return out


def run_benchmark(ref_depths, ref_values, tgt_depths, tgt_values, true_anchors,
                  severities=(1.0, 3.0, 5.0), cfg: Optional[ReviewConfig] = None):
    cfg = cfg or ReviewConfig(vlm_enabled=False)
    results: List[Dict[str, Any]] = []
    for sev in severities:
        perturbed = perturb_anchors(true_anchors, sev, seed=42)
        # numeric proposer
        suggestions = propose_numeric(ref_depths, ref_values, tgt_depths, tgt_values, perturbed, cfg)
        # apply all suggestions greedily
        anchors = perturbed
        for s in sorted(suggestions, key=lambda x: x.improvement(), reverse=True):
            pass
        results.append({
            "severity": sev,
            "n_perturbed": len(perturbed),
            "n_suggestions": len(suggestions),
        })
    return results
