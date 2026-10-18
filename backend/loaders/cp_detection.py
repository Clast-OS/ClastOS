"""Measurement-type detection for capillary pressure files."""
from __future__ import annotations

from typing import List, Tuple

KEYWORDS = {
    "MICP": ["mercury", "intrusion", "hg", "autopore", "pore throat", "entry pressure", "pore diameter", "porosim", "capillary", "pc"],
    "POROUS_PLATE": ["porous plate", "porous disk", "semi-permeable", "equilibration", "produced vol", "produced volume", "step"],
    "CENTRIFUGE": ["centrifuge", "rpm", "centrifugal", "r_top", "r_bottom", "r top", "r bottom", "rotational"],
}


def detect_measurement_type(headers: List[str], text: str = "") -> Tuple[str, float]:
    """Return (type, confidence) based on headers + text. Defaults to MICP if ambiguous."""
    haystack = " ".join(headers).lower() + " " + (text or "").lower()
    scores = {k: 0 for k in KEYWORDS}
    for typ, kws in KEYWORDS.items():
        for kw in kws:
            if kw in haystack:
                scores[typ] += 1
    # boost centrifuge if rpm present
    if "rpm" in haystack:
        scores["CENTRIFUGE"] += 2
    # boost MICP if mercury present
    if "mercury" in haystack or "intrusion" in haystack:
        scores["MICP"] += 2
    # porous plate if 'produced volume' + 'equilibration' or 'step'
    if "produced" in haystack and ("equil" in haystack or "step" in haystack):
        scores["POROUS_PLATE"] += 2
    # porous plate vs centrifuge: centrifuge has rpm
    if "rpm" in haystack:
        scores["POROUS_PLATE"] = max(0, scores["POROUS_PLATE"] - 1)
    total = sum(scores.values()) or 1
    # tie-break: prefer centrifuge if rpm present, MICP if mercury/intrusion present
    best_score = max(scores.values())
    candidates = [k for k, v in scores.items() if v == best_score]
    if len(candidates) > 1:
        if "rpm" in haystack and "CENTRIFUGE" in candidates:
            best = "CENTRIFUGE"
        elif ("mercury" in haystack or "intrusion" in haystack) and "MICP" in candidates:
            best = "MICP"
        else:
            best = candidates[0]
    else:
        best = candidates[0]
    conf = scores[best] / max(total, 1) if total else 0.0
    if scores[best] == 0:
        # default
        return "MICP", 0.33
    return best, round(min(conf, 1.0), 3)