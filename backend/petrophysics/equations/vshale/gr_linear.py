from __future__ import annotations

import numpy as np

from .base import preserve_nans


def compute(igr: np.ndarray) -> np.ndarray:
    return preserve_nans(igr, igr)
