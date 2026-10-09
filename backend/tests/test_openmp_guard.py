"""OpenMP guard regression: booster libs and torch must share one process.

XGBoost/CatBoost/LightGBM each bundle their own libomp and torch brings
another; fitting a booster and then a torch model in one process used to
deadlock inside the autograd engine (no output, killed only by timeout).
The OMP_NUM_THREADS=1 guard in backend/main.py and tests/conftest.py keeps
this sequence fast. Skips cleanly when any party is missing.
"""
from __future__ import annotations

import importlib.util

import numpy as np
import pytest

pytestmark = [
    pytest.mark.skipif(
        importlib.util.find_spec("torch") is None, reason="torch not installed"
    ),
    pytest.mark.skipif(
        importlib.util.find_spec("petrophysics.prediction.deep_regressor") is None,
        reason="deep regressors not present",
    ),
    pytest.mark.timeout(300),
]


def _linear_data(n: int = 60, seed: int = 5):
    rng = np.random.default_rng(seed)
    matrix = rng.uniform(0.0, 10.0, (n, 3))
    target = 2.0 * matrix[:, 0] + rng.normal(0.0, 0.1, n)
    return matrix, target


def test_boosters_then_deep_share_process_without_deadlock():
    from petrophysics.prediction.regressor import (
        fit_regressor,
        predict_regressor,
    )

    for booster in ("catboost", "xgboost"):
        if importlib.util.find_spec(booster) is None:
            pytest.skip(f"{booster} not installed")
    matrix, target = _linear_data()
    for booster in ("catboost", "xgboost"):
        fit_regressor(matrix, target, booster, 42)
    model = fit_regressor(matrix, target, "cnn1d", 42)
    assert np.isfinite(predict_regressor(model, matrix)).all()
