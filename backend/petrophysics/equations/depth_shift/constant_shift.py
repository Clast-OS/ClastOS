import numpy as np

from .. import EquationDefinition, EquationInput, EquationOutput

EQUATION = EquationDefinition(
    id="depth_shift_constant",
    name="Constant Depth Shift",
    description="Applies a constant depth offset to a depth array.",
    reference="ClastOS canonical depth-shift scaffold",
    inputs=[
        EquationInput("depth", "Depth array", "ndarray"),
        EquationInput("shift", "Depth offset", "float"),
    ],
    outputs=[EquationOutput("shifted_depth", "Shifted depth array", "ndarray")],
)


def compute(depth: np.ndarray, shift: float, **params) -> dict:
    shifted_depth = depth + float(shift)
    return {"shifted_depth": shifted_depth, "shift": float(shift)}
