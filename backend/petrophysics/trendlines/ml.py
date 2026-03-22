from __future__ import annotations

import numpy as np

from .ml_fallback import fit_linear_fallback

TRENDLINE = {"id": "ml", "name": "ML Trendlines"}


def fit_random_forest(x: np.ndarray, y: np.ndarray, hyperparams: dict, cv_folds: int) -> dict:
    runtime = _load_runtime()
    if not runtime:
        return fit_linear_fallback(x, y, cv_folds)
    params = {**hyperparams, "random_state": hyperparams.get("random_state", 42)}
    return runtime["summarize"](runtime["forest"](**params), x, y, cv_folds)


def fit_gradient_boosting(x: np.ndarray, y: np.ndarray, hyperparams: dict, cv_folds: int) -> dict:
    runtime = _load_runtime()
    if not runtime:
        return fit_linear_fallback(x, y, cv_folds)
    params = {**hyperparams, "random_state": hyperparams.get("random_state", 42)}
    return runtime["summarize"](runtime["boosting"](**params), x, y, cv_folds)


def fit_gaussian_process(x: np.ndarray, y: np.ndarray, cv_folds: int) -> dict:
    runtime = _load_runtime()
    if not runtime:
        return fit_linear_fallback(x, y, cv_folds)
    model = runtime["gaussian"](kernel=runtime["rbf"]() + runtime["white"](), n_restarts_optimizer=5)
    return runtime["summarize"](model, x, y, cv_folds, use_std=True)


def fit_neural_network(x: np.ndarray, y: np.ndarray, hyperparams: dict, cv_folds: int) -> dict:
    runtime = _load_runtime()
    if not runtime:
        return fit_linear_fallback(x, y, cv_folds)
    params = {**hyperparams, "random_state": hyperparams.get("random_state", 42)}
    return runtime["summarize"](runtime["network"](**params), x, y, cv_folds)


def fit_svr(x: np.ndarray, y: np.ndarray, hyperparams: dict, cv_folds: int) -> dict:
    runtime = _load_runtime()
    if not runtime:
        return fit_linear_fallback(x, y, cv_folds)
    return runtime["summarize"](runtime["svr"](**hyperparams), x, y, cv_folds)


def fit(algorithm: str, x: np.ndarray, y: np.ndarray, hyperparams: dict, cv_folds: int) -> dict:
    if algorithm == "random_forest":
        return fit_random_forest(x, y, hyperparams, cv_folds)
    if algorithm == "gradient_boosting":
        return fit_gradient_boosting(x, y, hyperparams, cv_folds)
    if algorithm == "gaussian_process":
        return fit_gaussian_process(x, y, cv_folds)
    if algorithm == "neural_network":
        return fit_neural_network(x, y, hyperparams, cv_folds)
    if algorithm == "svr":
        return fit_svr(x, y, hyperparams, cv_folds)
    raise ValueError("Unsupported algorithm")


def _load_runtime() -> dict | None:
    try:
        from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
        from sklearn.gaussian_process import GaussianProcessRegressor
        from sklearn.gaussian_process.kernels import RBF, WhiteKernel
        from sklearn.neural_network import MLPRegressor
        from sklearn.svm import SVR

        from .ml_support import summarize_model
    except Exception:
        return None
    return {
        "boosting": GradientBoostingRegressor, "forest": RandomForestRegressor,
        "gaussian": GaussianProcessRegressor, "network": MLPRegressor,
        "rbf": RBF, "summarize": summarize_model, "svr": SVR, "white": WhiteKernel,
    }
