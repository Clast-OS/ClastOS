from __future__ import annotations

import numpy as np

from .classical_custom import fit_custom, safe_eval_equation
from .classical_exponential import evaluate_exponential, fit_exponential
from .classical_linear import evaluate_linear, fit_linear
from .classical_logarithmic import evaluate_logarithmic, fit_logarithmic
from .classical_pickett import evaluate_pickett, fit_pickett
from .classical_polynomial import evaluate_polynomial, fit_polynomial
from .classical_power_law import evaluate_power_law, fit_power_law

TRENDLINE = {"id": "classical", "name": "Classical Trendlines"}
FITTERS = {
    "linear": fit_linear, "polynomial": fit_polynomial, "power_law": fit_power_law,
    "exponential": fit_exponential, "logarithmic": fit_logarithmic, "pickett": fit_pickett,
}
EVALUATORS = {
    "linear": evaluate_linear, "polynomial": evaluate_polynomial, "power_law": evaluate_power_law,
    "exponential": evaluate_exponential, "logarithmic": evaluate_logarithmic, "pickett": evaluate_pickett,
}


def fit(kind: str, x: np.ndarray, y: np.ndarray, degree: int = 1, equation: str | None = None) -> dict:
    if kind == "custom":
        if not equation:
            raise ValueError("Custom equation is required")
        return fit_custom(x, equation)
    if kind not in FITTERS:
        raise ValueError("Unsupported trendline type")
    return FITTERS[kind](x, y) if kind != "polynomial" else FITTERS[kind](x, y, degree)


def evaluate(kind: str, x: np.ndarray, coefficients: list[float], degree: int = 1, equation: str | None = None) -> np.ndarray:
    if kind == "custom":
        return safe_eval_equation(equation or "", x)
    return EVALUATORS[kind](x, coefficients, degree)
