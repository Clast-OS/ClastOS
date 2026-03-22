import numpy as np


def fit_polynomial(x: np.ndarray, y: np.ndarray, degree: int) -> dict:
    coefficients = np.polyfit(x, y, degree).tolist()
    parts: list[str] = []
    for power, coeff in enumerate(reversed(coefficients)):
        term = f"{coeff:.3f}" if power == 0 else f"{coeff:.3f}x"
        if power > 1:
            term = f"{term}^{power}"
        parts.append(term)
    return {
        "coefficients": coefficients,
        "equation_str": "y = " + " + ".join(parts),
        "y_pred": np.polyval(coefficients, x),
    }


def evaluate_polynomial(x: np.ndarray, coefficients: list[float], _: int = 1) -> np.ndarray:
    return np.polyval(coefficients, x)
