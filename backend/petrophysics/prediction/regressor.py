from __future__ import annotations

import base64
from io import BytesIO
from typing import Any

import numpy as np

DEFAULT_ALGORITHM = "extratrees"
SUPPORTED_ALGORITHMS = ("extratrees", "random_forest")
N_ESTIMATORS = 300
MIN_SAMPLES_LEAF = 5
RANDOM_STATE = 42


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


def fit_regressor(matrix: np.ndarray, target: np.ndarray, algorithm: str, random_state: int) -> Any:
    """Fit a tree regressor. Pure function: arrays in, fitted estimator out."""
    from sklearn.ensemble import ExtraTreesRegressor, RandomForestRegressor

    name = str(algorithm or DEFAULT_ALGORITHM).strip().lower()
    if name == "extratrees":
        model = ExtraTreesRegressor(
            n_estimators=N_ESTIMATORS, min_samples_leaf=MIN_SAMPLES_LEAF,
            n_jobs=-1, random_state=int(random_state),
        )
    elif name == "random_forest":
        model = RandomForestRegressor(
            n_estimators=N_ESTIMATORS, min_samples_leaf=MIN_SAMPLES_LEAF,
            n_jobs=-1, random_state=int(random_state),
        )
    else:
        raise ValueError(
            f"Unsupported algorithm {algorithm!r}. Choose one of: {', '.join(SUPPORTED_ALGORITHMS)}."
        )
    model.fit(matrix, target.ravel())
    return model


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
