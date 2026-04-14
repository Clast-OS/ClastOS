from __future__ import annotations

import numpy as np

from .base import preserve_nans


def compute(igr: np.ndarray) -> np.ndarray:
    values = 0.083 * ((2.0 ** (3.7 * igr)) - 1.0)
    return preserve_nans(igr, values)
