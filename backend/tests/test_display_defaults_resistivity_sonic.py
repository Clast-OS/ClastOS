"""Tests for curve display defaults: resistivity, sonic, color avoidance."""
import pytest
from database.display_defaults import get_display_defaults


def test_rdep_is_log_scale(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "RDEP")
    assert defaults["quantity_type"] == "deep_resistivity"
    assert defaults["scale_type"] == "log"
    assert defaults["scale_min"] == pytest.approx(0.2)
    assert defaults["scale_max"] == pytest.approx(2000)


def test_dt_is_reversed(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "DT")
    assert defaults["quantity_type"] == "compressional_slowness"
    assert defaults["scale_reversed"] is True
    assert defaults["scale_min"] == pytest.approx(140)
    assert defaults["scale_max"] == pytest.approx(40)


def test_resistivity_depth_sequence(display_defaults_conn):
    deep = get_display_defaults(display_defaults_conn["conn"], "RDEP")
    medium = get_display_defaults(display_defaults_conn["conn"], "RMED")
    shallow = get_display_defaults(display_defaults_conn["conn"], "RSHA")
    assert deep["color_hex"] == "#EF4444"
    assert medium["color_hex"] == "#F97316"
    assert shallow["color_hex"] == "#EAB308"


def test_color_avoidance(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "RHOZ", ["#F59E0B"])
    assert defaults["color_hex"] == "#FBBF24"


def test_color_avoidance_all_slots_used(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "RHOB", ["#F59E0B", "#FBBF24", "#FCD34D"])
    assert defaults["color_hex"] not in {"#F59E0B", "#FBBF24", "#FCD34D"}


def test_unknown_curve_returns_generic_defaults(display_defaults_conn):
    defaults = get_display_defaults(display_defaults_conn["conn"], "XXXX")
    assert defaults["color_hex"] == "#6B7280"
    assert defaults["scale_min"] is None
    assert defaults["scale_max"] is None
    assert defaults["overlay_group"] is None
