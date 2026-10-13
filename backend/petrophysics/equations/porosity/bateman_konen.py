from __future__ import annotations

import numpy as np

from .. import EquationDefinition, EquationInput, EquationOutput

EQUATION = EquationDefinition(
    id="porosity_bateman_konen",
    name="PHIT from Density-Neutron (Bateman-Konen)",
    description=(
        "Total crossplot porosity and apparent matrix density from bulk "
        "density and neutron logs via nonlinear pseudo-minerals."
    ),
    reference="Bateman and Konen, 1977",
    inputs=[
        EquationInput("rho_b", "Bulk density log reading (g/cc)", "ndarray"),
        EquationInput("phi_n", "Neutron response, limestone units (decimal)", "ndarray"),
        EquationInput("rho_mf", "Mud filtrate density (g/cc)", "float"),
    ],
    outputs=[
        EquationOutput("phit", "Total crossplot porosity (decimal)", "ndarray"),
        EquationOutput("rho_ma_a", "Apparent matrix density (g/cc)", "ndarray"),
    ],
)

LIMESTONE_MATRIX_DENSITY = 2.71
SHALE_PSEUDO_DENSITY = 4.0


def compute_density_porosity(
    rho_b: np.ndarray | float, rho_mf: float
) -> np.ndarray:
    """Limestone density porosity: (2.71 - RHO_B) / (2.71 - RHO_MF).

    Zero-division (RHO_MF == 2.71) and non-finite inputs yield NaN per
    frame instead of raising.
    """
    rb = np.asarray(rho_b, dtype=float)
    denom = LIMESTONE_MATRIX_DENSITY - float(rho_mf)
    with np.errstate(divide="ignore", invalid="ignore"):
        phi_d = (LIMESTONE_MATRIX_DENSITY - rb) / denom
    phi_d = np.where(denom == 0.0, np.nan, phi_d)
    return np.where(np.isfinite(rb), phi_d, np.nan)


def compute(
    rho_b: np.ndarray | float,
    phi_n: np.ndarray | float,
    rho_mf: float = 1.0,
) -> dict[str, np.ndarray]:
    """Bateman-Konen (1977) crossplot porosity with pseudo-minerals.

    Gas branch (PHI_N < PHI_D): PHI_Da = 1.0, PHI_Na from the 16x
    exponent. Liquid/shaly branch (PHI_N >= PHI_D): PHI_Da from the
    4.0 g/cc shale pseudo-density, PHI_Na from the 5x exponent.
    Zero-division frames (PHI_Da == PHI_Na, PHIT == 1) and non-finite
    inputs yield NaN per frame instead of raising.
    """
    rb, pn = np.broadcast_arrays(
        np.asarray(rho_b, dtype=float), np.asarray(phi_n, dtype=float)
    )
    mf = float(rho_mf)
    out_shape = rb.shape
    rb = rb.reshape(-1)
    pn = pn.reshape(-1)

    phi_d = compute_density_porosity(rb, mf).reshape(-1)
    gas = pn < phi_d

    phi_da = np.empty_like(rb)
    phi_na = np.empty_like(rb)

    with np.errstate(divide="ignore", invalid="ignore", over="ignore"):
        # Gas-bearing branch.
        x_gas = -(16.0 * pn + 0.4)
        phi_na_gas = -(2.06 * pn + 1.17) + np.power(10.0, x_gas)
        # Liquid-filled / shaly branch (numpy division so RHO_MF == 2.71
        # yields inf/NaN under errstate instead of raising).
        denom_mf = np.float64(LIMESTONE_MATRIX_DENSITY - mf)
        phi_da_liq = np.divide(
            np.float64(LIMESTONE_MATRIX_DENSITY - SHALE_PSEUDO_DENSITY),
            denom_mf,
        )
        x_liq = -(5.0 * pn + 0.16)
        phi_na_liq = 0.7 - np.power(10.0, x_liq)

    phi_da = np.where(gas, 1.0, phi_da_liq)
    phi_da = np.where((~gas) & (denom_mf == 0.0), np.nan, phi_da)
    phi_na = np.where(gas, phi_na_gas, phi_na_liq)

    with np.errstate(divide="ignore", invalid="ignore"):
        denom = phi_da - phi_na
        phit = (phi_da * pn - phi_d * phi_na) / denom
        phit = np.where(denom == 0.0, np.nan, phit)
        rho_ma_a = (rb - phit * mf) / (1.0 - phit)
        rho_ma_a = np.where((1.0 - phit) == 0.0, np.nan, rho_ma_a)

    valid = np.isfinite(rb) & np.isfinite(pn) & np.isfinite(phi_d)
    phit = np.where(valid, phit, np.nan)
    rho_ma_a = np.where(valid & np.isfinite(phit), rho_ma_a, np.nan)

    return {"phit": phit.reshape(out_shape), "rho_ma_a": rho_ma_a.reshape(out_shape), "phi_d": phi_d.reshape(out_shape)}
