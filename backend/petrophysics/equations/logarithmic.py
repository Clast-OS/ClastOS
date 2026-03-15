import numpy as np
from ..equations import EquationDefinition, EquationInput, EquationOutput

EQUATION = EquationDefinition(
    id="trendline_logarithmic",
    name="Logarithmic Trendline",
    description="Fits a logarithmic equation y = a + b * ln(x).",
    reference="Standard Mathematics",
    inputs=[
        EquationInput("x", "X array", "ndarray"),
        EquationInput("y", "Y array", "ndarray")
    ],
    outputs=[
        EquationOutput("y_pred", "Predicted Y array", "ndarray"),
        EquationOutput("coefficients", "a and b parameters", "list[float]")
    ]
)

def compute(x: np.ndarray, y: np.ndarray, **params) -> dict:
    if np.any(x <= 0):
        raise ValueError("Logarithmic fit requires positive x values")
    slope, intercept = np.polyfit(np.log(x), y, 1)
    coefficients = [float(intercept), float(slope)]
    y_pred = intercept + slope * np.log(x)
    return {
        "y_pred": y_pred,
        "coefficients": coefficients,
        "equation_str": f"y = {coefficients[0]:.3f} + {coefficients[1]:.3f}ln(x)"
    }

def evaluate(x: np.ndarray, coefficients: list[float], **params) -> np.ndarray:
    return coefficients[0] + coefficients[1] * np.log(x)
