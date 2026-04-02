"""Tests for curve display defaults: GR, density, neutron."""
import pytest
from database.display_defaults import get_display_defaults


def test_gr_maps_to_gamma_ray_defaults(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "GR")
    assert defaults["quantity_type"] == "gamma_ray"
    assert defaults["color_hex"] == "#10B981"
    assert defaults["scale_min"] == 0
    assert defaults["scale_max"] == 150
    assert defaults["scale_type"] == "linear"


def test_rhob_maps_to_bulk_density_defaults(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "RHOB")
    assert defaults["quantity_type"] == "bulk_density"
    assert defaults["color_hex"] == "#F59E0B"
    assert defaults["scale_min"] == pytest.approx(1.95)
    assert defaults["scale_max"] == pytest.approx(2.95)
    assert defaults["scale_type"] == "linear"


def test_rhoz_also_maps_to_bulk_density(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "RHOZ")
    assert defaults["quantity_type"] == "bulk_density"
    assert defaults["color_hex"] == "#F59E0B"


def test_nphi_is_forward(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "NPHI")
    assert defaults["quantity_type"] == "neutron_porosity"
    assert defaults["scale_reversed"] is False
    assert defaults["scale_min"] == pytest.approx(-0.15)
    assert defaults["scale_max"] == pytest.approx(0.45)
