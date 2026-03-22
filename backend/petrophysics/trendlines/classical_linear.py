import numpy as np


def fit_linear(x: np.ndarray, y: np.ndarray) -> dict:
    slope, intercept = np.polyfit(x, y, 1)
    coefficients = [float(intercept), float(slope)]
    return {
        "coefficients": coefficients,
        "equation_str": f"y = {coefficients[0]:.3f} + {coefficients[1]:.3f}x",
        "y_pred": slope * x + intercept,
    }


def evaluate_linear(x: np.ndarray, coefficients: list[float], _: int = 1) -> np.ndarray:
    return coefficients[1] * x + coefficients[0]
