import numpy as np


def fit_exponential(x: np.ndarray, y: np.ndarray) -> dict:
    if np.any(y <= 0):
        raise ValueError("Exponential fit requires positive y values")
    slope, intercept = np.polyfit(x, np.log(y), 1)
    coefficients = [float(np.exp(intercept)), float(slope)]
    y_pred = coefficients[0] * np.exp(coefficients[1] * x)
    return {
        "coefficients": coefficients,
        "equation_str": f"y = {coefficients[0]:.3f} * e^({coefficients[1]:.3f}x)",
        "y_pred": y_pred,
    }


def evaluate_exponential(x: np.ndarray, coefficients: list[float], _: int = 1) -> np.ndarray:
    return coefficients[0] * np.exp(coefficients[1] * x)
