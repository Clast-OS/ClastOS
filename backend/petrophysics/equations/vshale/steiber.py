from __future__ import annotations

import numpy as np

from .base import preserve_nans


def compute(igr: np.ndarray) -> np.ndarray:
    values = igr / np.clip(3.0 - (2.0 * igr), 1e-9, None)
    return preserve_nans(igr, values)
