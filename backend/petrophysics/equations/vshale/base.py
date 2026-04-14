from __future__ import annotations

import numpy as np


def normalize_igr(values: np.ndarray, low: float, high: float) -> np.ndarray:
    span = max(high - low, 1e-9)
    igr = (values - low) / span
    return np.clip(igr, 0.0, 1.0)


def preserve_nans(source: np.ndarray, result: np.ndarray) -> np.ndarray:
    out = np.asarray(result, dtype=float)
    out[~np.isfinite(source)] = np.nan
    return np.clip(out, 0.0, 1.0)
