import numpy as np


def fit_logarithmic(x: np.ndarray, y: np.ndarray) -> dict:
    if np.any(x <= 0):
        raise ValueError("Logarithmic fit requires positive x values")
    slope, intercept = np.polyfit(np.log(x), y, 1)
    coefficients = [float(intercept), float(slope)]
    return {
        "coefficients": coefficients,
        "equation_str": f"y = {coefficients[0]:.3f} + {coefficients[1]:.3f}ln(x)",
        "y_pred": intercept + slope * np.log(x),
    }


def evaluate_logarithmic(x: np.ndarray, coefficients: list[float], _: int = 1) -> np.ndarray:
    return coefficients[0] + coefficients[1] * np.log(x)
