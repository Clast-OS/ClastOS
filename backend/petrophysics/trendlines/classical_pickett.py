import numpy as np


def fit_pickett(log_rt: np.ndarray, log_phi: np.ndarray) -> dict:
    if np.any(log_phi <= 0) or np.any(log_rt <= 0):
        raise ValueError("Pickett plot requires positive values")
    slope, intercept = np.polyfit(np.log10(log_phi), np.log10(log_rt), 1)
    coefficients = [float(intercept), float(slope)]
    y_pred = slope * np.log10(log_phi) + intercept
    return {
        "coefficients": coefficients,
        "equation_str": f"log(Rt) = {intercept:.3f} + {slope:.3f} log(phi)",
        "y_pred": y_pred,
    }


def evaluate_pickett(x: np.ndarray, coefficients: list[float], _: int = 1) -> np.ndarray:
    return np.polyval([coefficients[1], coefficients[0]], np.log10(x))
