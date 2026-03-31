import uuid

import duckdb
import pytest

from database.display_defaults import get_display_defaults
from database.auto_layout import get_auto_layout
from database.schema import init_schema


@pytest.fixture
def conn():
    connection = duckdb.connect(":memory:")
    init_schema(connection)

    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())

    connection.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')",
        [user_id],
    )
    connection.execute(
        """
        INSERT INTO projects (
            project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version
        )
        VALUES (?, 'Display Defaults', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')
        """,
        [project_id, user_id],
    )
    connection.execute(
        "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)",
        [well_id, project_id, user_id],
    )
    connection.execute(
        """
        INSERT INTO datasets (
            dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by
        )
        VALUES (?, ?, 'test.las', 'raw', 1000, 2000, 'MD', ?)
        """,
        [dataset_id, well_id, user_id],
    )

    def add_curve(curve_name: str) -> str:
        curve_id = str(uuid.uuid4())
        connection.execute(
            """
            INSERT INTO curves (
                curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type,
                unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by
            )
            VALUES (?, ?, ?, ?, ?, 'raw', 'UNIT', 'UNIT', 1000, 2000, 10, 1, 2, 1.5, ?)
            """,
            [curve_id, dataset_id, well_id, curve_name, curve_name, user_id],
        )
        return curve_id

    yield {
        "conn": connection,
        "well_id": well_id,
        "add_curve": add_curve,
    }

    connection.close()


def test_gr_maps_to_gamma_ray_defaults(conn):
    defaults = get_display_defaults(conn["conn"], "GR")
    assert defaults["quantity_type"] == "gamma_ray"
    assert defaults["color_hex"] == "#10B981"
    assert defaults["scale_min"] == 0
    assert defaults["scale_max"] == 150
    assert defaults["scale_type"] == "linear"


def test_rhob_maps_to_bulk_density_defaults(conn):
    defaults = get_display_defaults(conn["conn"], "RHOB")
    assert defaults["quantity_type"] == "bulk_density"
    assert defaults["color_hex"] == "#F59E0B"
    assert defaults["scale_min"] == pytest.approx(1.95)
    assert defaults["scale_max"] == pytest.approx(2.95)
    assert defaults["scale_type"] == "linear"


def test_rhoz_also_maps_to_bulk_density(conn):
    defaults = get_display_defaults(conn["conn"], "RHOZ")
    assert defaults["quantity_type"] == "bulk_density"
    assert defaults["color_hex"] == "#F59E0B"


def test_nphi_is_forward(conn):
    defaults = get_display_defaults(conn["conn"], "NPHI")
    assert defaults["quantity_type"] == "neutron_porosity"
    assert defaults["scale_reversed"] is False
    assert defaults["scale_min"] == pytest.approx(-0.15)
    assert defaults["scale_max"] == pytest.approx(0.45)


def test_rdep_is_log_scale(conn):
    defaults = get_display_defaults(conn["conn"], "RDEP")
    assert defaults["quantity_type"] == "deep_resistivity"
    assert defaults["scale_type"] == "log"
    assert defaults["scale_min"] == pytest.approx(0.2)
    assert defaults["scale_max"] == pytest.approx(2000)


def test_dt_is_reversed(conn):
    defaults = get_display_defaults(conn["conn"], "DT")
    assert defaults["quantity_type"] == "compressional_slowness"
    assert defaults["scale_reversed"] is True
    assert defaults["scale_min"] == pytest.approx(140)
    assert defaults["scale_max"] == pytest.approx(40)


def test_resistivity_depth_sequence(conn):
    deep = get_display_defaults(conn["conn"], "RDEP")
    medium = get_display_defaults(conn["conn"], "RMED")
    shallow = get_display_defaults(conn["conn"], "RSHA")
    assert deep["color_hex"] == "#EF4444"
    assert medium["color_hex"] == "#F97316"
    assert shallow["color_hex"] == "#EAB308"


def test_color_avoidance(conn):
    defaults = get_display_defaults(conn["conn"], "RHOZ", ["#F59E0B"])
    assert defaults["color_hex"] == "#FBBF24"


def test_color_avoidance_all_slots_used(conn):
    defaults = get_display_defaults(conn["conn"], "RHOB", ["#F59E0B", "#FBBF24", "#FCD34D"])
    assert defaults["color_hex"] not in {"#F59E0B", "#FBBF24", "#FCD34D"}


def test_unknown_curve_returns_generic_defaults(conn):
    defaults = get_display_defaults(conn["conn"], "XXXX")
    assert defaults["color_hex"] == "#6B7280"
    assert defaults["scale_min"] is None
    assert defaults["scale_max"] is None
    assert defaults["overlay_group"] is None


def test_auto_layout_groups_correctly(conn):
    add_curve = conn["add_curve"]
    add_curve("GR")
    add_curve("RHOB")
    add_curve("NPHI")
    add_curve("RDEP")
    add_curve("RMED")

    layout = get_auto_layout(conn["conn"], conn["well_id"])
    panel_names = [panel["panel_name"] for panel in layout["panels"]]

    assert panel_names == ["Gamma Ray", "Density/Neutron", "Resistivity"]


def test_auto_layout_density_neutron_same_panel(conn):
    add_curve = conn["add_curve"]
    add_curve("RHOB")
    add_curve("NPHI")

    layout = get_auto_layout(conn["conn"], conn["well_id"])
    density_panel = next(panel for panel in layout["panels"] if panel["overlay_group"] == "density_neutron")
    curve_names = {track["curve_name"] for track in density_panel["tracks"]}

    assert curve_names == {"RHOB", "NPHI"}


def test_auto_layout_depth_curve_excluded(conn):
    add_curve = conn["add_curve"]
    add_curve("DEPT")
    add_curve("GR")

    layout = get_auto_layout(conn["conn"], conn["well_id"])
    track_names = [track["curve_name"] for panel in layout["panels"] for track in panel["tracks"]]

    assert "DEPT" not in track_names
