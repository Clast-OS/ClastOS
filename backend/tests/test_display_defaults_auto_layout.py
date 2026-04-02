"""Tests for auto-layout functionality."""
from database.auto_layout import get_auto_layout


def test_auto_layout_groups_correctly(display_defaults_conn):
    add_curve = display_defaults_conn["add_curve"]
    add_curve("GR")
    add_curve("RHOB")
    add_curve("NPHI")
    add_curve("RDEP")
    add_curve("RMED")
    layout = get_auto_layout(display_defaults_conn["conn"], display_defaults_conn["well_id"])
    panel_names = [panel["panel_name"] for panel in layout["panels"]]
    assert panel_names == ["Gamma Ray", "Density/Neutron", "Resistivity"]


def test_auto_layout_density_neutron_same_panel(display_defaults_conn):
    add_curve = display_defaults_conn["add_curve"]
    add_curve("RHOB")
    add_curve("NPHI")
    layout = get_auto_layout(display_defaults_conn["conn"], display_defaults_conn["well_id"])
    density_panel = next(panel for panel in layout["panels"] if panel["overlay_group"] == "density_neutron")
    curve_names = {track["curve_name"] for track in density_panel["tracks"]}
    assert curve_names == {"RHOB", "NPHI"}


def test_auto_layout_depth_curve_excluded(display_defaults_conn):
    add_curve = display_defaults_conn["add_curve"]
    add_curve("DEPT")
    add_curve("GR")
    layout = get_auto_layout(display_defaults_conn["conn"], display_defaults_conn["well_id"])
    track_names = [track["curve_name"] for panel in layout["panels"] for track in panel["tracks"]]
    assert "DEPT" not in track_names
