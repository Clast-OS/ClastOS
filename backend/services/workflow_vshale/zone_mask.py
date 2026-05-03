"""Zone masking for Vshale computation."""
from __future__ import annotations

from typing import Any

import numpy as np


def build_zone_mask(depths: np.ndarray, intervals: list[dict[str, Any]]) -> np.ndarray:
    if not intervals:
        return np.zeros(depths.shape, dtype=bool)
    mask = np.zeros(depths.shape, dtype=bool)
    for interval in intervals:
        top = interval.get("top_md")
        base = interval.get("base_md")
        if top is None or base is None:
            continue
        mask |= (depths >= float(top)) & (depths <= float(base))
    return mask
