import numpy as np


def fit_power_law(x: np.ndarray, y: np.ndarray) -> dict:
    if np.any(x <= 0) or np.any(y <= 0):
        raise ValueError("Power law requires positive values")
    slope, intercept = np.polyfit(np.log(x), np.log(y), 1)
    coefficients = [float(np.exp(intercept)), float(slope)]
    y_pred = coefficients[0] * np.power(x, coefficients[1])
    return {
        "coefficients": coefficients,
        "equation_str": f"y = {coefficients[0]:.3f} * x^{coefficients[1]:.3f}",
        "y_pred": y_pred,
    }


def evaluate_power_law(x: np.ndarray, coefficients: list[float], _: int = 1) -> np.ndarray:
    return coefficients[0] * np.power(x, coefficients[1])
