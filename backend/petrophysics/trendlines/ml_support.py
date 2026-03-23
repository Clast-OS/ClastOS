from io import BytesIO

import numpy as np

from .trendline_metrics import calculate_r2, calculate_rmse, confidence_band


def summarize_model(model, x: np.ndarray, y: np.ndarray, cv_folds: int, use_std: bool = False) -> dict:
    from sklearn.model_selection import cross_val_score
    import joblib
    cv_scores = cross_val_score(model, x, y, cv=cv_folds, scoring='r2').tolist() if cv_folds > 1 else []
    model.fit(x, y)
    y_pred = model.predict(x)
    x_smooth = np.linspace(float(np.min(x)), float(np.max(x)), 200).reshape(-1, 1)
    if use_std:
        y_smooth, sigma = model.predict(x_smooth, return_std=True)
        ci_upper, ci_lower = (y_smooth + 2 * sigma).tolist(), (y_smooth - 2 * sigma).tolist()
    else:
        y_smooth = model.predict(x_smooth)
        upper, lower = confidence_band(y_smooth, 0.95)
        ci_upper, ci_lower = upper.tolist(), lower.tolist()
    buffer = BytesIO()
    joblib.dump(model, buffer)
    return {
        "curve_x": x_smooth.flatten().tolist(), "curve_y": np.asarray(y_smooth, dtype=float).tolist(),
        "ci_upper": ci_upper, "ci_lower": ci_lower, "cv_scores": cv_scores,
        "r2": round(calculate_r2(y, y_pred), 4), "rmse": round(calculate_rmse(y, y_pred), 4),
        "model_bytes": buffer.getvalue(),
    }
