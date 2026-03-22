import numpy as np

from .trendline_metrics import calculate_r2, calculate_rmse, confidence_band


def fit_linear_fallback(x: np.ndarray, y: np.ndarray, cv_folds: int) -> dict:
    values = x.flatten()
    coeffs = np.polyfit(values, y, 1)
    y_pred = np.polyval(coeffs, values)
    scores = []
    if cv_folds > 1:
        indices = np.arange(len(values))
        for fold in np.array_split(indices, cv_folds):
            train_idx = np.setdiff1d(indices, fold)
            train = np.polyfit(values[train_idx], y[train_idx], 1)
            preds = train[0] * values[fold] + train[1]
            scores.append(calculate_r2(y[fold], preds))
    curve_x = np.linspace(float(np.min(values)), float(np.max(values)), 200)
    curve_y = coeffs[0] * curve_x + coeffs[1]
    upper, lower = confidence_band(curve_y, 0.95)
    return {
        "curve_x": curve_x.tolist(), "curve_y": curve_y.tolist(),
        "ci_upper": upper.tolist(), "ci_lower": lower.tolist(),
        "cv_scores": scores, "r2": round(calculate_r2(y, y_pred), 4),
        "rmse": round(calculate_rmse(y, y_pred), 4), "model_bytes": None,
    }
