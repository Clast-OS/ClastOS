from __future__ import annotations

import numpy as np

from .base import preserve_nans


def compute(igr: np.ndarray) -> np.ndarray:
    values = 0.33 * ((2.0 ** (2.0 * igr)) - 1.0)
    return preserve_nans(igr, values)
