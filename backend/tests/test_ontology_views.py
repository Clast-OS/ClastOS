"""Ontology nested view: shape contract, scoping, and skip rules."""
import duckdb
import pytest

from database.schema import init_schema
from ontology.views import inventory_wells


@pytest.fixture
def conn() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect()
    init_schema(c, lightweight=True)
    c.execute(
        "INSERT INTO users (user_id, username, machine_name, role)"
        " VALUES ('tester', 'test', 'test-mach', 'admin')"
    )
    for pid, name in (("p1", "P1"), ("p2", "P2")):
        c.execute(
            "INSERT INTO projects (project_id, project_name, coordinate_system,"
            " depth_reference, unit_system, created_by, software_version)"
            f" VALUES ('{pid}', '{name}', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
        )
    c.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w1', 'Well-A', 'p1', 'tester', TRUE),"
        " ('w2', 'Well-B', 'p1', 'tester', TRUE),"
        " ('w3', 'Well-gone', 'p1', 'tester', FALSE),"
        " ('w9', 'Well-Z', 'p2', 'tester', TRUE)"
    )
    c.execute(
        "INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id,"
        " depth_type, loaded_by, is_active) VALUES ('d1', 'Raw', 'las', 'w1', 'MD',"
        " 'tester', TRUE), ('d2', 'Empty', 'las', 'w1', 'MD', 'tester', TRUE),"
        " ('d3', 'Old', 'las', 'w1', 'MD', 'tester', FALSE),"
        " ('d9', 'Foreign', 'las', 'w9', 'MD', 'tester', TRUE)"
    )
    c.execute(
        "INSERT INTO curves (curve_id, curve_name, curve_type, unit, unit_original,"
        " depth_from, depth_to, point_count, well_id, dataset_id, measurement,"
        " loaded_by, is_active) VALUES ('c1', 'GR', 'raw', 'GAPI', 'GAPI', 100.0,"
        " 200.5, 10, 'w1', 'd1', 'gamma_ray', 'tester', TRUE), ('c0', 'NPHI', 'raw',"
        " 'PU', 'PU', 100.0, 200.0, 0, 'w1', 'd1', 'neutron_porosity', 'tester',"
        " TRUE), ('c9', 'GR', 'raw', 'GAPI', 'GAPI', 100.0, 200.0, 10, 'w9', 'd9',"
        " 'gamma_ray', 'tester', TRUE)"
    )
    c.execute(
        "INSERT INTO zone_datasets (id, well_id, name, kind, envelope_top_md,"
        " envelope_base_md, created_at, updated_at) VALUES ('z1', 'w1', 'Zonation',"
        " 'custom', 100.0, 200.0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
    )
    c.execute(
        "INSERT INTO zone_slots (id, dataset_id, ord, zone_name, top_md, base_md,"
        " created_at, updated_at) VALUES ('s1', 'z1', 1, 'Reservoir', 100.0, 150.0,"
        " CURRENT_TIMESTAMP, CURRENT_TIMESTAMP), ('s2', 'z1', 2, NULL, 150.0, 200.0,"
        " CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
    )
    c.execute(
        "INSERT INTO waveform_channels (waveform_id, dataset_id, well_id,"
        " channel_name, channel_name_original, unit_original, description,"
        " dimension, shape, value_dtype, n_levels, depth_from, depth_to, values,"
        " depths, depths_original, loaded_by, is_active)"
        " VALUES ('wf1', 'd1', 'w1', 'WFA3_MONO', 'WFA3_MONO', '', 'monopole',"
        " '[1, 13, 512]', '[8, 13, 512]', 'int16', 8, 100.0, 103.5, '', '', '',"
        " 'tester', TRUE),"
        " ('wf2', 'd1', 'w1', 'GONE_MONO', 'GONE_MONO', '', '', '[]', '[8, 4]',"
        " 'int16', 8, 100.0, 103.5, '', '', '', 'tester', FALSE),"
        " ('wf9', 'd9', 'w9', 'OTHER_MONO', 'OTHER_MONO', '', '', '[]', '[8, 4]',"
        " 'int16', 8, 100.0, 103.5, '', '', '', 'tester', TRUE)"
    )
    yield c
    c.close()


def test_view_shape_contract(conn: duckdb.DuckDBPyConnection) -> None:
    well = next(w for w in inventory_wells(conn, "p1") if w["well_id"] == "w1")
    assert set(well) == {
        "well_id", "well_name", "curve_count", "depth_from", "depth_to",
        "unit_system", "date_loaded", "datasets", "shift_tables",
    }
    assert well["curve_count"] == 1
    assert well["depth_from"] == 100.0
    assert well["depth_to"] == 200.5
    assert well["unit_system"] == "M"
    assert well["shift_tables"] == []
    dataset = next(ds for ds in well["datasets"] if ds["id"] == "d1")
    assert set(dataset) == {"id", "name", "dataset_type", "curves", "waveform_channels"}
    waveform = dataset["waveform_channels"][0]
    assert set(waveform) == {"channel_name", "shape", "value_dtype", "n_levels"}
    assert (waveform["channel_name"], waveform["value_dtype"]) == ("WFA3_MONO", "int16")
    assert waveform["shape"] == [8, 13, 512]
    assert waveform["n_levels"] == 8
    curve = dataset["curves"][0]
    assert set(curve) == {"curve_id", "name", "unit", "category", "point_count", "curve_group"}
    assert (curve["name"], curve["unit"], curve["category"]) == ("GR", "GAPI", "raw")
    # Ungrouped curves carry no group so the browser attaches them directly.
    assert curve["curve_group"] is None
    zonation = next(ds for ds in well["datasets"] if ds["dataset_type"] == "zonation")
    assert set(zonation) == {"id", "name", "dataset_type", "curves", "zones"}
    assert set(zonation["zones"][0]) == {"id", "name", "top_md", "base_md"}


def test_view_exposes_curve_groups(conn: duckdb.DuckDBPyConnection) -> None:
    """Grouped curves (e.g. SONIC_LAB outputs) carry their group name."""
    conn.execute(
        "INSERT INTO curves (curve_id, curve_name, curve_type, unit, unit_original,"
        " depth_from, depth_to, point_count, well_id, dataset_id, measurement,"
        " curve_group, loaded_by, is_active) VALUES ('c2', 'STC_P_R', 'workflow',"
        " 'us/ft', 'us/ft', 100.0, 200.0, 10, 'w1', 'd1', 'sonic_dt',"
        " 'SONIC_LAB', 'tester', TRUE)"
    )
    well = next(w for w in inventory_wells(conn, "p1") if w["well_id"] == "w1")
    dataset = next(ds for ds in well["datasets"] if ds["id"] == "d1")
    by_name = {c["name"]: c for c in dataset["curves"]}
    assert by_name["STC_P_R"]["curve_group"] == "SONIC_LAB"
    assert by_name["GR"]["curve_group"] is None


def test_view_is_project_scoped(conn: duckdb.DuckDBPyConnection) -> None:
    wells = inventory_wells(conn, "p1")
    assert {w["well_id"] for w in wells} == {"w1", "w2"}
    assert {w["well_id"] for w in inventory_wells(conn, "p2")} == {"w9"}
    assert inventory_wells(conn, "missing") == []


def test_view_skips_empty_and_inactive(conn: duckdb.DuckDBPyConnection) -> None:
    well = next(w for w in inventory_wells(conn, "p1") if w["well_id"] == "w1")
    assert [ds["id"] for ds in well["datasets"] if ds["dataset_type"] != "zonation"] == ["d1"]
    curves = next(ds for ds in well["datasets"] if ds["id"] == "d1")["curves"]
    assert [c["curve_id"] for c in curves] == ["c1"]
    zonation = next(ds for ds in well["datasets"] if ds["dataset_type"] == "zonation")
    assert [z["id"] for z in zonation["zones"]] == ["s1"]
    # Waveform rows follow the same scoping rules as curves: only active
    # rows of this well's datasets appear, in name order.
    waveforms = next(ds for ds in well["datasets"] if ds["id"] == "d1")["waveform_channels"]
    assert [wf["channel_name"] for wf in waveforms] == ["WFA3_MONO"]
    empty = next(w for w in inventory_wells(conn, "p1") if w["well_id"] == "w2")
    assert empty["datasets"] == []
    assert empty["curve_count"] == 0
