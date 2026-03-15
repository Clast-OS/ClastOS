import numpy as np
from ..equations import EquationDefinition, EquationInput, EquationOutput

EQUATION = EquationDefinition(
    id="trendline_power_law",
    name="Power Law Trendline",
    description="Fits a power law equation y = ax^b.",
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
    if np.any(x <= 0) or np.any(y <= 0):
        raise ValueError("Power law requires positive values")
    log_x = np.log(x)
    log_y = np.log(y)
    slope, intercept = np.polyfit(log_x, log_y, 1)
    a = float(np.exp(intercept))
    b = float(slope)
    y_pred = a * np.power(x, b)
    coefficients = [a, b]
    return {
        "y_pred": y_pred,
        "coefficients": coefficients,
        "equation_str": f"y = {a:.3f} * x^{b:.3f}"
    }

def evaluate(x: np.ndarray, coefficients: list[float], **params) -> np.ndarray:
    return coefficients[0] * np.power(x, coefficients[1])
