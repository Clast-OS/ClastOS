"""Tests for the scope oracle service — build_universe."""
import pytest
import uuid
from datetime import datetime
from services.scope_oracle import build_universe
from database.schema import init_schema


@pytest.fixture
def conn(tmp_path):
    """Real ClastOS schema in-memory DuckDB."""
    import duckdb
    c = duckdb.connect()
    init_schema(c, lightweight=True)

    c.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES ('tester', 'test', 'test-mach', 'admin')")
    c.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES ('test', 'Test Project', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')")

    yield c
    c.close()


def _seed_wells(conn):
    conn.execute("INSERT INTO wells (well_id, well_name, project_id, field, operator, basin, loaded_by, is_active) VALUES ('w1','Well-A','test','F1','Op1','B1','tester',TRUE)")
    conn.execute("INSERT INTO wells (well_id, well_name, project_id, field, operator, basin, loaded_by, is_active) VALUES ('w2','Well-B','test','F1','Op1','B1','tester',TRUE)")
    conn.execute("INSERT INTO wells (well_id, well_name, project_id, field, operator, basin, loaded_by, is_active) VALUES ('w3','Well-C','test','F2','Op2','B2','tester',TRUE)")


def _seed_datasets(conn):
    conn.execute("INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id, depth_type, loaded_by) VALUES ('d1','Raw-A','las','w1','MD','tester')")
    conn.execute("INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id, depth_type, loaded_by) VALUES ('d2','Raw-B','las','w2','MD','tester')")
    conn.execute("INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id, depth_type, loaded_by) VALUES ('d3','Harmonized','harmonized','w1','MD','tester')")


def _seed_curves(conn):
    conn.execute("INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, well_id, dataset_id, measurement, loaded_by) VALUES ('c1','GR','raw','GAPI',100.0,200.0,1000,'w1','d1','gamma_ray','tester')")
    conn.execute("INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, well_id, dataset_id, measurement, loaded_by) VALUES ('c2','GR','raw','GAPI',100.0,200.0,2000,'w2','d2','gamma_ray','tester')")
    conn.execute("INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, well_id, dataset_id, measurement, loaded_by) VALUES ('c3','NPHI','raw','PU',100.0,200.0,500,'w1','d1','neutron_porosity','tester')")
    conn.execute("INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, well_id, dataset_id, measurement, loaded_by) VALUES ('c4','GR','raw','GAPI',100.0,200.0,1500,'w1','d3','gamma_ray','tester')")


def _seed_zones(conn):
    now = datetime.utcnow()
    conn.execute("INSERT INTO zone_datasets (id, well_id, name, kind, envelope_top_md, envelope_base_md, created_at, updated_at) VALUES ('zd1','w1','Zonation1','custom',50.0,250.0,?,?)", [now, now])
    conn.execute("INSERT INTO zone_slots (id, dataset_id, ord, zone_name, top_md, base_md, created_at, updated_at) VALUES ('z1','zd1',1,'Reservoir',100.0,200.0,?,?)", [now, now])
    conn.execute("INSERT INTO zone_slots (id, dataset_id, ord, zone_name, top_md, base_md, created_at, updated_at) VALUES ('z2','zd1',2,'Shale',200.0,250.0,?,?)", [now, now])


# --- stats / counts ---

def test_empty_project(conn):
    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["total_wells"] == 0
    assert result["stats"]["matching_curve_groups"] == 0


def test_single_well_with_gr(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["total_wells"] == 3
    assert result["stats"]["matching_wells"] == 2      # w1 and w2 have GR
    assert result["stats"]["matching_curve_groups"] == 1  # only "GR" name satisfies
    assert result["stats"]["total_curve_groups"] == 2  # "GR" and "NPHI"


def test_mnemonic_axis(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "mnemonic", "value": "GR"})
    assert result["stats"]["matching_curve_groups"] == 1  # curve_name "GR" matches


def test_measurement_axis_uses_alias_when_curve_measurement_is_missing(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)
    conn.execute(
        "INSERT INTO aliases (alias_id, original_name, mnemonic, standard_mnemonic, quantity_type, confidence, source) "
        "VALUES (?, 'GAMMA', 'GAMMA', 'GR', 'gamma_ray', 'high', 'pwls')",
        [str(uuid.uuid4())],
    )
    conn.execute(
        "INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id, depth_type, loaded_by) "
        "VALUES ('d4','Raw-C','las','w3','MD','tester')"
    )
    conn.execute(
        "INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, well_id, dataset_id, measurement, loaded_by) "
        "VALUES ('c5','GAMMA','raw','GAPI',100.0,200.0,1000,'w3','d4',NULL,'tester')"
    )

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["matching_wells"] == 3
    gamma = next(g for g in result["curve_groups"] if g["curve_name"] == "GAMMA")
    assert gamma["measurement"] == "gamma_ray"


def test_scope_oracle_filters_wells_to_project(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) "
        "VALUES ('other', 'Other Project', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )
    conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, field, operator, basin, loaded_by, is_active) "
        "VALUES ('other-well','Well-Z','other','F9','Op9','B9','tester',TRUE)"
    )
    conn.execute(
        "INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id, depth_type, loaded_by) "
        "VALUES ('other-ds','Raw-Z','las','other-well','MD','tester')"
    )
    conn.execute(
        "INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, well_id, dataset_id, measurement, loaded_by) "
        "VALUES ('other-curve','GR','raw','GAPI',100.0,200.0,1000,'other-well','other-ds','gamma_ray','tester')"
    )

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["total_wells"] == 3
    assert all(well["well_id"] != "other-well" for well in result["wells"])


# --- curve groups ---

def test_curve_groups_deduplicated_by_name(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    # c1, c2, c4 all named "GR" → ONE group named "GR" with 3 instances
    gr_groups = [g for g in result["curve_groups"] if g["curve_name"] == "GR"]
    assert len(gr_groups) == 1
    assert gr_groups[0]["instance_count"] == 3
    assert gr_groups[0]["well_count"] == 2  # w1 and w2
    assert gr_groups[0]["satisfies_requirement"] is True


def test_curve_group_instances_have_depth_range(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    gr = next(g for g in result["curve_groups"] if g["curve_name"] == "GR")
    c1_inst = next(i for i in gr["instances"] if i["curve_id"] == "c1")
    assert c1_inst["depth_min_md"] == 100.0
    assert c1_inst["depth_max_md"] == 200.0


def test_non_matching_curve_group_not_satisfies(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    nphi = next(g for g in result["curve_groups"] if g["curve_name"] == "NPHI")
    assert nphi["satisfies_requirement"] is False


# --- dataset groups ---

def test_dataset_groups_deduplicated_by_name(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    # d1="Raw-A" (w1), d2="Raw-B" (w2), d3="Harmonized" (w1) → 3 distinct names
    assert result["stats"]["total_dataset_groups"] == 3
    assert result["stats"]["matching_dataset_groups"] == 3  # all have GR or similar


def test_dataset_group_well_count(conn):
    # Add two datasets with the same name in different wells
    _seed_wells(conn)
    conn.execute("INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id, depth_type, loaded_by) VALUES ('dx1','Raw LAS','las','w1','MD','tester')")
    conn.execute("INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id, depth_type, loaded_by) VALUES ('dx2','Raw LAS','las','w2','MD','tester')")
    conn.execute("INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, well_id, dataset_id, measurement, loaded_by) VALUES ('cx1','GR','raw','GAPI',100.0,200.0,1000,'w1','dx1','gamma_ray','tester')")
    conn.execute("INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, well_id, dataset_id, measurement, loaded_by) VALUES ('cx2','GR','raw','GAPI',100.0,200.0,2000,'w2','dx2','gamma_ray','tester')")

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    raw_las = next(g for g in result["dataset_groups"] if g["dataset_name"] == "Raw LAS")
    assert raw_las["well_count"] == 2
    assert len(raw_las["instances"]) == 2


# --- zones ---

def test_zones_with_overlap(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)
    _seed_zones(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["total_zones"] == 2
    reservoir = [z for z in result["zones"] if z["zone_name"] == "Reservoir"]
    assert len(reservoir) == 1
    assert reservoir[0]["satisfies_requirement"] is True


def test_zones_have_dataset_name(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)
    _seed_zones(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    z = result["zones"][0]
    assert z["zonation_dataset_name"] == "Zonation1"
