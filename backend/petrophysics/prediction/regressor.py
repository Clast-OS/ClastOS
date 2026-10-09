"""Regressor estimation, calibration, and prediction.

BUNDLE CONTRACT (mandatory for all models):
Every fitted estimator must survive:
    estimator = fit_regressor(...)
    payload = serialize_estimator(estimator)
    restored = deserialize_estimator(payload)
    preds = predict_regressor(restored, matrix)
with identical columns, indicator order pinned, and log-flag convention intact.
The bundle JSON-serializes:
- algorithm: str
- feature_names: list[str]
- target: str
- log_flags: list[bool]
- random_state: int
- estimator: base64-encoded joblib payload
- well_indicators: {"wells": list[str]} | None
- lineage: dict with split_plan, masked intervals, etc.
Every supported estimator MUST be joblib-picklable and round-trip through this contract.
"""
from __future__ import annotations

import base64
from io import BytesIO
from typing import Any

import numpy as np

DEFAULT_ALGORITHM = "extratrees"
N_ESTIMATORS = 300
MIN_SAMPLES_LEAF = 5
RANDOM_STATE = 42
RIDGE_ALPHA = 1.0
CATBOOST_ITERATIONS = 300
CATBOOST_DEPTH = 6
CATBOOST_LEARNING_RATE = 0.05
HGB_MAX_ITER = 200
HGB_LEARNING_RATE = 0.05
HUBER_EPSILON = 1.35
ELASTICNET_L1_RATIOS = (0.1, 0.5, 0.7, 0.9, 0.95, 0.99, 1.0)
MLP_HIDDEN_LAYERS = (64, 32)
MLP_MAX_ITER = 200
# SVR (RBF kernel default; scale-sensitive, so callers should standardize).
SVR_KERNEL = "rbf"
SVR_C = 1.0
SVR_EPSILON = 0.1
SVR_GAMMA = "scale"
# KNN instance-based regression.
KNN_NEIGHBORS = 5
KNN_WEIGHTS = "distance"
# Gaussian Process: RBF kernel with fixed signal scale, learned length scale.
GP_LENGTH_SCALE = 1.0
GP_ALPHA = 1e-2
# XGBoost (installed; LightGBM is capability-gated at fit time).
XGB_N_ESTIMATORS = 300
XGB_MAX_DEPTH = 6
XGB_LEARNING_RATE = 0.05
XGB_SUBSAMPLE = 0.9
XGB_COLSAMPLE = 0.9
LGBM_NUM_LEAVES = 31
# Deep-learning defaults (torch capability-gated in deep_regressor).
DEEP_CNN_KERNEL = 3
DEEP_CNN_FILTERS = 32
DEEP_HIDDEN_UNITS = 64
DEEP_LAYERS = 1
DEEP_DROPOUT = 0.0

# Capability map: every supported algorithm declares its needs so services
# branch on capabilities instead of growing `if algorithm ==` chains.
# needs_density: resolves a density column from feature_names (Gardner).
# uses_indicators: accepts one-hot well indicator columns.
# probabilistic: produces uncertainty/quantiles (quantile/GP/NGBoost).
# quantile: pinball level for HGB variants (None = squared-error point fit).
# extra_dep: third-party package beyond sklearn/numpy (None = stdlib stack).
# native_categories: consumes well identity as a native categorical column.
ALGORITHM_CAPABILITIES: dict[str, dict[str, object]] = {
    "extratrees": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "random_forest": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "ridge": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "gardner": {"needs_density": True, "uses_indicators": False, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "hgb": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "hgb_p10": {"needs_density": False, "uses_indicators": True, "probabilistic": True, "quantile": 0.1, "extra_dep": None, "native_categories": False},
    "hgb_p50": {"needs_density": False, "uses_indicators": True, "probabilistic": True, "quantile": 0.5, "extra_dep": None, "native_categories": False},
    "hgb_p90": {"needs_density": False, "uses_indicators": True, "probabilistic": True, "quantile": 0.9, "extra_dep": None, "native_categories": False},
    "huber": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "bayesian_ridge": {"needs_density": False, "uses_indicators": True, "probabilistic": True, "quantile": None, "extra_dep": None, "native_categories": False},
    "elasticnet": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "mlp": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "catboost": {"needs_density": False, "uses_indicators": False, "probabilistic": False, "quantile": None, "extra_dep": "catboost", "native_categories": True},
    # --- Newly added methods ---------------------------------------------
    "ols": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "svr": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "knn": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": None, "native_categories": False},
    "xgboost": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": "xgboost", "native_categories": False},
    "lightgbm": {"needs_density": False, "uses_indicators": True, "probabilistic": False, "quantile": None, "extra_dep": "lightgbm", "native_categories": False},
    "gaussian_process": {"needs_density": False, "uses_indicators": False, "probabilistic": True, "quantile": None, "extra_dep": None, "native_categories": False},
    # --- Deep learning (torch capability-gated) ---------------------------
    "cnn1d": {"needs_density": False, "uses_indicators": False, "probabilistic": False, "quantile": None, "extra_dep": "torch", "native_categories": False},
    "lstm": {"needs_density": False, "uses_indicators": False, "probabilistic": False, "quantile": None, "extra_dep": "torch", "native_categories": False},
    "gru": {"needs_density": False, "uses_indicators": False, "probabilistic": False, "quantile": None, "extra_dep": "torch", "native_categories": False},
}

SUPPORTED_ALGORITHMS = tuple(ALGORITHM_CAPABILITIES.keys())

# Consolidated quantile HGB: the three legacy variants shrink to "hgb" plus a
# quantile parameter. Saved models trained under hgb_p10/hgb_p50/hgb_p90 keep
# loading through the aliases below — they resolve to ("hgb", quantile).
LEGACY_ALGORITHM_ALIASES: dict[str, tuple[str, float | None]] = {
    "hgb_p10": ("hgb", 0.1),
    "hgb_p50": ("hgb", 0.5),
    "hgb_p90": ("hgb", 0.9),
}


def resolve_algorithm(name: str) -> tuple[str, float | None]:
    """Map an algorithm name (including legacy quantile variants) to its
    canonical (algorithm, quantile) pair. Unknown names raise ValueError."""
    key = str(name or DEFAULT_ALGORITHM).strip().lower()
    if key in LEGACY_ALGORITHM_ALIASES:
        return LEGACY_ALGORITHM_ALIASES[key]
    if key in ALGORITHM_CAPABILITIES:
        return key, ALGORITHM_CAPABILITIES[key].get("quantile")
    raise ValueError(
        f"Unsupported algorithm {name!r}. Choose one of: {', '.join(SUPPORTED_ALGORITHMS)}"
        f" (legacy variants {', '.join(LEGACY_ALGORITHM_ALIASES)} are also accepted)."
    )


def algorithm_capabilities(name: str) -> dict[str, object]:
    """Capability record for a supported algorithm name. Pure function.
    Legacy quantile variants (hgb_p10/p50/p90) resolve through their alias."""
    key = str(name or DEFAULT_ALGORITHM).strip().lower()
    if key in LEGACY_ALGORITHM_ALIASES:
        key = LEGACY_ALGORITHM_ALIASES[key][0]
    if key not in ALGORITHM_CAPABILITIES:
        raise ValueError(
            f"Unsupported algorithm {name!r}. Choose one of: {', '.join(SUPPORTED_ALGORITHMS)}."
        )
    return ALGORITHM_CAPABILITIES[key]
# Curve names that identify the density column for the Gardner prior.
DENSITY_NAMES = ("bulk_density", "den", "rhob", "density")
# Classic Gardner constants (RHOB in g/cc, Vp in ft/s): RHOB = a * Vp^b,
# DT[us/ft] = 1e6 / Vp, i.e. log10(DT) = 6 + log10(a)/b - log10(RHOB)/b.
CLASSIC_GARDNER_ALPHA = 0.23
CLASSIC_GARDNER_BETA = 0.25


def classic_gardner(density_index: int = 0) -> CalibratedGardner:
    """Uncalibrated textbook Gardner prior (no fitting). Pure function."""
    import math

    intercept = 6.0 + (math.log10(CLASSIC_GARDNER_ALPHA) / CLASSIC_GARDNER_BETA)
    slope = -1.0 / CLASSIC_GARDNER_BETA
    return CalibratedGardner(intercept, slope, density_index)


def normalize_name(value: str) -> str:
    """Strip measurement:/mnemonic: prefixes and lowercase for matching."""
    text = str(value or "").strip()
    if ":" in text:
        text = text.split(":", 1)[1]
    return text.strip().lower()


def apply_log_transform(matrix: np.ndarray, flags: list[bool]) -> np.ndarray:
    """Copy matrix with log10 applied to flagged columns. Non-positive becomes NaN."""
    output = np.array(matrix, dtype=float, copy=True)
    for index, flagged in enumerate(flags):
        if not flagged:
            continue
        column = output[:, index]
        with np.errstate(divide="ignore", invalid="ignore"):
            output[:, index] = np.where(column > 0, np.log10(column), np.nan)
    return output


def fit_regressor(
    matrix: np.ndarray,
    target: np.ndarray,
    algorithm: str,
    random_state: int,
    feature_names: list[str] | None = None,
    log_flags: list[bool] | None = None,
    cat_values: list[str] | None = None,
    quantile: float | None = None,
) -> Any:
    """Fit a regressor. Pure function: arrays in, fitted estimator out.

    Tree/linear algorithms need no names. The Gardner prior resolves its
    density column from feature_names (and inverts a log transform when the
    column arrived logged), so services pass both through; CatBoost consumes
    well identity natively via cat_values. For HistGradientBoosting an
    explicit quantile (0..1) switches the loss to pinball — the consolidated
    replacement for the legacy hgb_p10/p50/p90 variants. Direct callers
    fitting trees may omit the extras.
    """
    from sklearn.ensemble import ExtraTreesRegressor, RandomForestRegressor
    from sklearn.linear_model import Ridge

    name = str(algorithm or DEFAULT_ALGORITHM).strip().lower()
    # Legacy quantile variants (hgb_p10/p50/p90) collapse into hgb + quantile.
    canonical, legacy_quantile = resolve_algorithm(name)
    capabilities = algorithm_capabilities(canonical)
    if legacy_quantile is not None and capabilities.get("quantile") is None:
        capabilities = {**capabilities, "quantile": legacy_quantile, "probabilistic": True}
    if canonical == "extratrees":
        model = ExtraTreesRegressor(
            n_estimators=N_ESTIMATORS, min_samples_leaf=MIN_SAMPLES_LEAF,
            n_jobs=-1, random_state=int(random_state),
        )
    elif canonical == "random_forest":
        model = RandomForestRegressor(
            n_estimators=N_ESTIMATORS, min_samples_leaf=MIN_SAMPLES_LEAF,
            n_jobs=-1, random_state=int(random_state),
        )
    elif canonical == "ridge":
        model = Ridge(alpha=RIDGE_ALPHA)
    elif canonical == "ols":
        from sklearn.linear_model import LinearRegression
        model = LinearRegression()
    elif canonical == "svr":
        from sklearn.svm import SVR
        model = SVR(kernel=SVR_KERNEL, C=SVR_C, epsilon=SVR_EPSILON, gamma=SVR_GAMMA)
    elif canonical == "knn":
        from sklearn.neighbors import KNeighborsRegressor
        model = KNeighborsRegressor(
            n_neighbors=KNN_NEIGHBORS, weights=KNN_WEIGHTS, n_jobs=-1,
        )
    elif canonical == "gaussian_process":
        from sklearn.gaussian_process import GaussianProcessRegressor
        from sklearn.gaussian_process.kernels import RBF, ConstantKernel
        kernel = ConstantKernel(GP_LENGTH_SCALE, constant_value_bounds="fixed") * RBF(
            length_scale=GP_LENGTH_SCALE, length_scale_bounds=(1e-2, 1e4)
        )
        model = GaussianProcessRegressor(
            kernel=kernel, alpha=GP_ALPHA, normalize_y=True, random_state=int(random_state),
        )
    elif canonical == "xgboost":
        from xgboost import XGBRegressor
        model = XGBRegressor(
            n_estimators=XGB_N_ESTIMATORS, max_depth=XGB_MAX_DEPTH,
            learning_rate=XGB_LEARNING_RATE, subsample=XGB_SUBSAMPLE,
            colsample_bytree=XGB_COLSAMPLE, n_jobs=-1, random_state=int(random_state),
        )
    elif canonical == "lightgbm":
        try:
            from lightgbm import LGBMRegressor
        except ImportError as exc:
            raise ValueError(
                "LightGBM is not installed in this environment. "
                "Pick another boosting algorithm (HGB or XGBoost) or install lightgbm."
            ) from exc
        model = LGBMRegressor(
            n_estimators=N_ESTIMATORS, max_depth=-1, num_leaves=LGBM_NUM_LEAVES,
            learning_rate=HGB_LEARNING_RATE, random_state=int(random_state), n_jobs=-1, verbose=-1,
        )
    elif canonical == "cnn1d":
        from petrophysics.prediction.deep_regressor import fit_cnn1d
        return fit_cnn1d(
            matrix, target, int(random_state),
            kernel_size=DEEP_CNN_KERNEL, filters=DEEP_CNN_FILTERS,
        )
    elif canonical in ("lstm", "gru"):
        from petrophysics.prediction.deep_regressor import fit_sequence
        return fit_sequence(
            matrix, target, int(random_state),
            cell_type=canonical,
            hidden_units=DEEP_HIDDEN_UNITS, layers=DEEP_LAYERS, dropout=DEEP_DROPOUT,
        )
    elif canonical.startswith("hgb"):
        if quantile is not None:
            quantile = float(quantile)
            if not 0.0 < quantile < 1.0:
                raise ValueError("Quantile must be between 0 and 1 (exclusive), e.g. 0.1, 0.5, 0.9.")
            capabilities = {**capabilities, "quantile": quantile, "probabilistic": True}
        model = _fit_hgb(capabilities, random_state=int(random_state))
    elif name == "huber":
        from sklearn.linear_model import HuberRegressor
        model = HuberRegressor(epsilon=HUBER_EPSILON)
    elif name == "bayesian_ridge":
        from sklearn.linear_model import BayesianRidge
        model = BayesianRidge()
    elif name == "elasticnet":
        from sklearn.linear_model import ElasticNetCV
        n_samples = len(target)
        cv = min(3, max(2, n_samples))
        model = ElasticNetCV(
            l1_ratio=list(ELASTICNET_L1_RATIOS),
            cv=cv,
            random_state=int(random_state),
        )
    elif name == "mlp":
        from sklearn.neural_network import MLPRegressor
        n_samples = len(target)
        model = MLPRegressor(
            hidden_layer_sizes=MLP_HIDDEN_LAYERS,
            max_iter=MLP_MAX_ITER,
            early_stopping=bool(n_samples >= 20),
            random_state=int(random_state),
        )
    elif name == "catboost":
        return fit_catboost(matrix, target, random_state=int(random_state), cat_values=cat_values)
    elif name == "gardner":
        return fit_gardner(matrix, target, feature_names, log_flags)
    else:
        raise ValueError(
            f"Unsupported algorithm {algorithm!r}. Choose one of: {', '.join(SUPPORTED_ALGORITHMS)}."
        )
    model.fit(matrix, target.ravel())
    return model


def with_well_categories(matrix: np.ndarray, well_names: list[str]) -> np.ndarray:
    """Append well identity as a trailing native-categorical (object) column.

    Pure function. The column rides last so curve-feature indices (Gardner
    density lookup, log flags) never shift. Unseen wells at predict time
    encode as their raw name, which CatBoost handles gracefully.
    """
    base = np.asarray(matrix, dtype=float)
    column = np.asarray([str(name) for name in well_names], dtype=object).reshape(-1, 1)
    if base.size == 0:
        return column
    full = np.empty((base.shape[0], base.shape[1] + 1), dtype=object)
    full[:, :-1] = base
    full[:, -1:] = column
    return full


def fit_catboost(
    matrix: np.ndarray,
    target: np.ndarray,
    random_state: int,
    cat_values: list[str] | None = None,
) -> Any:
    """Fit CatBoost. With well names it trains natively categorical
    (ordered target statistics instead of one-hot dummies); without them it
    fits a plain numeric booster. Pure function (Apache-2.0 dependency)."""
    from catboost import CatBoostRegressor

    y = np.asarray(target, dtype=float).ravel()
    params = {
        "iterations": CATBOOST_ITERATIONS,
        "depth": CATBOOST_DEPTH,
        "learning_rate": CATBOOST_LEARNING_RATE,
        "loss_function": "RMSE",
        "random_seed": int(random_state),
        "verbose": False,
        "allow_writing_files": False,
    }
    if cat_values is None:
        model = CatBoostRegressor(**params)
        model.fit(np.asarray(matrix, dtype=float), y)
        return model
    full = with_well_categories(matrix, cat_values)
    model = CatBoostRegressor(**params, cat_features=[full.shape[1] - 1])
    model.fit(full, y)
    return model


def _fit_hgb(capabilities: dict[str, object], random_state: int = RANDOM_STATE):
    """HistGradientBoosting point or pinball-quantile estimator."""
    from sklearn.ensemble import HistGradientBoostingRegressor

    quantile = capabilities.get("quantile")
    if quantile is None:
        return HistGradientBoostingRegressor(
            loss="squared_error",
            max_iter=HGB_MAX_ITER,
            learning_rate=HGB_LEARNING_RATE,
            random_state=int(random_state),
        )
    return HistGradientBoostingRegressor(
        loss="quantile",
        quantile=float(quantile),
        max_iter=HGB_MAX_ITER,
        learning_rate=HGB_LEARNING_RATE,
        random_state=int(random_state),
    )


class CalibratedGardner:
    """Calibrated power-law sonic prior: log10(DT) = a + b * log10(RHOB).

    Closed form, no iterations: ordinary least squares on the finite log
    pairs. Behaves like any sklearn estimator from the outside (predict +
    joblib round-trip), so Benchmark, Train, Predict and saved models treat
    physics and trees through the same ports.
    """

    def __init__(self, intercept: float, slope: float, density_index: int, density_logged: bool = False):
        self.intercept = float(intercept)
        self.slope = float(slope)
        self.density_index = int(density_index)
        self.density_logged = bool(density_logged)

    def _log_density(self, matrix: np.ndarray) -> np.ndarray:
        column = np.asarray(matrix, dtype=float)[:, self.density_index]
        if self.density_logged:
            return column
        with np.errstate(divide="ignore", invalid="ignore"):
            return np.where(column > 0, np.log10(column), np.nan)

    def predict(self, matrix: np.ndarray) -> np.ndarray:
        logs = self._log_density(matrix)
        return np.asarray(10.0 ** (self.intercept + self.slope * logs), dtype=float)


def fit_gardner(
    matrix: np.ndarray,
    target: np.ndarray,
    feature_names: list[str] | None,
    log_flags: list[bool] | None = None,
) -> CalibratedGardner:
    """Calibrate the Gardner-form prior on train rows. Pure function."""
    names = [normalize_name(name) for name in feature_names or []]
    density_index = next(
        (i for i, name in enumerate(names) if name in DENSITY_NAMES), -1
    )
    if density_index < 0 or density_index >= np.asarray(matrix).shape[1]:
        raise ValueError(
            "The Gardner prior needs a density feature "
            f"(one of: {', '.join(DENSITY_NAMES)}). "
            "Add it to the feature measurements."
        )
    flags = [bool(flag) for flag in log_flags or []]
    density_logged = bool(flags[density_index]) if density_index < len(flags) else False
    column = np.asarray(matrix, dtype=float)[:, density_index]
    if density_logged:
        log_density = column
    else:
        with np.errstate(divide="ignore", invalid="ignore"):
            log_density = np.where(column > 0, np.log10(column), np.nan)
    actual = np.asarray(target, dtype=float).ravel()
    with np.errstate(divide="ignore", invalid="ignore"):
        log_target = np.where(actual > 0, np.log10(actual), np.nan)
    finite = np.isfinite(log_density) & np.isfinite(log_target)
    if int(finite.sum()) < 2:
        raise ValueError(
            "Need at least 2 rows with positive density and target to "
            "calibrate the Gardner prior."
        )
    x = log_density[finite]
    y = log_target[finite]
    slope, intercept = np.polyfit(x, y, 1)
    return CalibratedGardner(float(intercept), float(slope), density_index, density_logged)


def predict_regressor(estimator: Any, matrix: np.ndarray) -> np.ndarray:
    """Predict one value per row. Pure function."""
    return np.asarray(estimator.predict(matrix), dtype=float).ravel()


def regression_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, Any]:
    """Blind/train metrics: RMSE, R², bias, sample count. Pure function."""
    actual = np.asarray(y_true, dtype=float).ravel()
    predicted = np.asarray(y_pred, dtype=float).ravel()
    residual = predicted - actual
    rmse = float(np.sqrt(np.mean(residual**2)))
    denom = float(((actual - actual.mean()) ** 2).sum())
    r2 = float(1.0 - (residual**2).sum() / denom) if denom > 0 else 0.0
    return {
        "rmse": round(rmse, 4),
        "r2": round(r2, 4),
        "bias": round(float(residual.mean()), 4),
        "sample_count": int(actual.size),
    }


def serialize_estimator(estimator: Any) -> str:
    """Joblib-serialize a fitted estimator to a JSON-safe base64 string.

    The model port crosses a JSON boundary (run records persist as JSON and
    POST /workflow/run returns the record), so the estimator travels as text.
    """
    import joblib

    buffer = BytesIO()
    joblib.dump(estimator, buffer)
    return base64.b64encode(buffer.getvalue()).decode("ascii")


def deserialize_estimator(payload: str) -> Any:
    """Restore an estimator from serialize_estimator output."""
    import joblib

    try:
        raw = base64.b64decode(str(payload).encode("ascii"))
    except Exception as exc:
        raise ValueError("The model bundle is corrupted (estimator payload is not valid base64).") from exc
    try:
        return joblib.load(BytesIO(raw))
    except Exception as exc:
        raise ValueError("The model bundle is corrupted (estimator payload cannot be loaded).") from exc
