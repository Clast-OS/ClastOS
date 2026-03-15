from typing import Any
import numpy as np
from ..equations import EquationDefinition, EquationInput, EquationOutput

EQUATION = EquationDefinition(
    id="trendline_linear",
    name="Linear Trendline",
    description="Fits a linear equation y = mx + c.",
    reference="Standard Mathematics",
    inputs=[
        EquationInput("x", "X array", "ndarray"),
        EquationInput("y", "Y array", "ndarray")
    ],
    outputs=[
        EquationOutput("y_pred", "Predicted Y array", "ndarray"),
        EquationOutput("coefficients", "Intercept and slope", "list[float]")
    ]
)

def compute(x: np.ndarray, y: np.ndarray, **params) -> dict:
    slope, intercept = np.polyfit(x, y, 1)
    coefficients = [float(intercept), float(slope)]
    y_pred = slope * x + intercept
    return {
        "y_pred": y_pred,
        "coefficients": coefficients,
        "equation_str": f"y = {coefficients[0]:.3f} + {coefficients[1]:.3f}x"
    }

def evaluate(x: np.ndarray, coefficients: list[float], **params) -> np.ndarray:
    return coefficients[1] * x + coefficients[0]
