import numpy as np
from ..equations import EquationDefinition, EquationInput, EquationOutput

EQUATION = EquationDefinition(
    id="trendline_pickett",
    name="Pickett Plot Trendline",
    description="Fits log(Rt) = log(Rw) - m * log(Phi).",
    reference="Pickett, 1966",
    inputs=[
        EquationInput("x", "Porosity array", "ndarray"),
        EquationInput("y", "Resistivity array", "ndarray")
    ],
    outputs=[
        EquationOutput("y_pred", "Predicted Y array", "ndarray"),
        EquationOutput("coefficients", "Intercept and slope", "list[float]")
    ]
)

def compute(x: np.ndarray, y: np.ndarray, **params) -> dict:
    if np.any(x <= 0) or np.any(y <= 0):
        raise ValueError("Pickett plot requires positive values")
    log_phi = np.log10(x)
    log_rt = np.log10(y)
    slope, intercept = np.polyfit(log_phi, log_rt, 1)
    
    m = -float(slope)
    rw_apparent = float(10 ** intercept)
    coefficients = [intercept, slope]
    y_pred = slope * log_phi + intercept
    
    return {
        "y_pred": y_pred,
        "coefficients": coefficients,
        "equation_str": f"log(Rt) = {intercept:.3f} + {slope:.3f} log(phi)"
    }

def evaluate(x: np.ndarray, coefficients: list[float], **params) -> np.ndarray:
    # y = m * log(phi) + c. Here y happens to be log(Rt)
    return np.polyval([coefficients[1], coefficients[0]], np.log10(x))
