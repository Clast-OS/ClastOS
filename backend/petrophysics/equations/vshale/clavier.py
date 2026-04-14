from __future__ import annotations

import numpy as np

from .base import preserve_nans


def compute(igr: np.ndarray) -> np.ndarray:
    values = 1.7 - np.sqrt(np.clip(3.38 - ((igr + 0.7) ** 2), 0.0, None))
    return preserve_nans(igr, values)
