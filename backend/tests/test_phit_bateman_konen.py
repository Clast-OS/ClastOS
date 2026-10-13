"""Unit coverage for the Bateman-Konen (1977) crossplot porosity equation.

Expected values are recomputed here with plain-Python arithmetic straight
from the spec steps (never the implementation under test).
"""

from __future__ import annotations

import math

import numpy as np
import pytest

from petrophysics.equations.porosity.bateman_konen import compute


def spec_phit(rho_b: float, phi_n: float, rho_mf: float) -> tuple[float, float]:
    phi_d = (2.71 - rho_b) / (2.71 - rho_mf)
    if phi_n < phi_d:
        phi_da = 1.0
        phi_na = -(2.06 * phi_n + 1.17) + math.pow(10.0, -(16.0 * phi_n + 0.4))
    else:
        phi_da = (2.71 - 4.0) / (2.71 - rho_mf)
        phi_na = 0.7 - math.pow(10.0, -(5.0 * phi_n + 0.16))
    phit = (phi_da * phi_n - phi_d * phi_na) / (phi_da - phi_na)
    rho_ma_a = (rho_b - phit * rho_mf) / (1.0 - phit)
    return phit, rho_ma_a


def test_liquid_branch_matches_spec():
    rho_b, phi_n, rho_mf = 2.3, 0.25, 1.0
    expected_phit, expected_ma = spec_phit(rho_b, phi_n, rho_mf)
    out = compute(np.array([rho_b]), np.array([phi_n]), rho_mf)
    assert out["phit"][0] == pytest.approx(expected_phit)
    assert out["rho_ma_a"][0] == pytest.approx(expected_ma)
    assert out["phit"][0] == pytest.approx(0.24522, rel=1e-4)


def test_gas_branch_matches_spec():
    rho_b, phi_n, rho_mf = 2.0, 0.05, 1.0
    expected_phit, expected_ma = spec_phit(rho_b, phi_n, rho_mf)
    out = compute(np.array([rho_b]), np.array([phi_n]), rho_mf)
    assert out["phit"][0] == pytest.approx(expected_phit)
    assert out["rho_ma_a"][0] == pytest.approx(expected_ma)
    assert out["phit"][0] == pytest.approx(0.24995, rel=1e-4)


def test_boundary_takes_liquid_branch():
    # PHI_N == PHI_D falls in the >= (liquid/shaly) branch per spec.
    rho_mf = 1.0
    rho_b = 2.3
    phi_d = (2.71 - rho_b) / (2.71 - rho_mf)
    out = compute(np.array([rho_b]), np.array([phi_d]), rho_mf)
    expected_phit, _ = spec_phit(rho_b, phi_d, rho_mf)
    assert np.isfinite(out["phit"][0])
    assert out["phit"][0] == pytest.approx(expected_phit)


def test_vectorized_mixed_branches():
    rho_b = np.array([2.3, 2.0, 2.5])
    phi_n = np.array([0.25, 0.05, 0.30])
    out = compute(rho_b, phi_n, 1.0)
    for i in range(3):
        expected_phit, expected_ma = spec_phit(float(rho_b[i]), float(phi_n[i]), 1.0)
        assert out["phit"][i] == pytest.approx(expected_phit)
        assert out["rho_ma_a"][i] == pytest.approx(expected_ma)


def test_nan_inputs_yield_nan_without_raising():
    out = compute(np.array([np.nan, 2.3, np.inf]), np.array([0.2, np.nan, 0.2]), 1.0)
    assert np.isnan(out["phit"]).all()
    assert np.isnan(out["rho_ma_a"]).all()


def test_filtrate_equal_to_matrix_density_yields_nan_without_raising():
    out = compute(np.array([2.3, 2.0]), np.array([0.25, 0.05]), 2.71)
    assert np.isnan(out["phit"]).all()
    assert np.isnan(out["rho_ma_a"]).all()


def test_nan_neutron_pairing_frame_stays_nan():
    # A missing neutron sample (as produced by out-of-tolerance pairing)
    # nulls exactly that frame while siblings compute.
    out = compute(np.array([2.3, 2.3]), np.array([np.nan, 0.25]), 1.0)
    assert np.isnan(out["phit"][0])
    assert np.isfinite(out["phit"][1])
