import numpy as np
from ..equations import EquationDefinition, EquationInput, EquationOutput

EQUATION = EquationDefinition(
    id="trendline_exponential",
    name="Exponential Trendline",
    description="Fits an exponential equation y = a * e^(bx).",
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
    if np.any(y <= 0):
        raise ValueError("Exponential fit requires positive y values")
    slope, intercept = np.polyfit(x, np.log(y), 1)
    a = float(np.exp(intercept))
    b = float(slope)
    y_pred = a * np.exp(b * x)
    coefficients = [a, b]
    return {
        "y_pred": y_pred,
        "coefficients": coefficients,
        "equation_str": f"y = {a:.3f} * e^({b:.3f}x)"
    }

def evaluate(x: np.ndarray, coefficients: list[float], **params) -> np.ndarray:
    return coefficients[0] * np.exp(coefficients[1] * x)
