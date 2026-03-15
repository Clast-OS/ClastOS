from typing import Any
import numpy as np
from ..equations import EquationDefinition, EquationInput, EquationOutput

EQUATION = EquationDefinition(
    id="trendline_polynomial",
    name="Polynomial Trendline",
    description="Fits a polynomial equation of n degree.",
    reference="Standard Mathematics",
    inputs=[
        EquationInput("x", "X array", "ndarray"),
        EquationInput("y", "Y array", "ndarray"),
        EquationInput("degree", "Degree of polynomial", "int")
    ],
    outputs=[
        EquationOutput("y_pred", "Predicted Y array", "ndarray"),
        EquationOutput("coefficients", "Polynomial coefficients", "list[float]")
    ]
)

def compute(x: np.ndarray, y: np.ndarray, **params) -> dict:
    degree = params.get('degree', 1)
    coefficients = np.polyfit(x, y, degree).tolist()
    y_pred = np.polyval(coefficients, x)
    
    parts = []
    for power, coeff in enumerate(reversed(coefficients)):
        if power == 0:
            parts.append(f"{coeff:.3f}")
        elif power == 1:
            parts.append(f"{coeff:.3f}x")
        else:
            parts.append(f"{coeff:.3f}x^{power}")
    equation_str = "y = " + " + ".join(parts)
    
    return {
        "y_pred": y_pred,
        "coefficients": coefficients,
        "equation_str": equation_str
    }

def evaluate(x: np.ndarray, coefficients: list[float], **params) -> np.ndarray:
    return np.polyval(coefficients, x)
