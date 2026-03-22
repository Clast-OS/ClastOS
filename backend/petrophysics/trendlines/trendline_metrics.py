import numpy as np


def calculate_r2(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    y_mean = np.mean(y_true)
    ss_tot = np.sum((y_true - y_mean) ** 2)
    if ss_tot == 0:
        return 0.0
    ss_res = np.sum((y_true - y_pred) ** 2)
    return float(1 - ss_res / ss_tot)


def calculate_rmse(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    return float(np.sqrt(np.mean((y_true - y_pred) ** 2)))


def confidence_band(y_pred: np.ndarray, confidence: float) -> tuple[np.ndarray, np.ndarray]:
    if confidence <= 0:
        return y_pred, y_pred
    delta = 1.96 * np.std(y_pred)
    return y_pred + delta, y_pred - delta
