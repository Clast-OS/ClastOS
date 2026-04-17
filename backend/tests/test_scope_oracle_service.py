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
    
    # Add a user to satisfy foreign key constraints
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


def _seed_curve_data(conn):
    # build_universe doesn't use curve_data yet, but we seed it if needed
    conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original) VALUES ('c1', 100.0, 100.0, 10.0, 10.0, 'GAPI')")


def _seed_zones(conn):
    now = datetime.utcnow()
    conn.execute("INSERT INTO zone_datasets (id, well_id, name, kind, envelope_top_md, envelope_base_md, created_at, updated_at) VALUES ('zd1','w1','Zonation1','custom',50.0,250.0,?,?)", [now, now])
    conn.execute("INSERT INTO zone_slots (id, dataset_id, ord, zone_name, top_md, base_md, created_at, updated_at) VALUES ('z1','zd1',1,'Reservoir',100.0,200.0,?,?)", [now, now])
    conn.execute("INSERT INTO zone_slots (id, dataset_id, ord, zone_name, top_md, base_md, created_at, updated_at) VALUES ('z2','zd1',2,'Shale',200.0,250.0,?,?)", [now, now])


def test_empty_project(conn):
    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["total_wells"] == 0
    assert result["stats"]["matching_curves"] == 0


def test_single_well_with_gr(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)
    # _seed_curve_data(conn) # Not needed for build_universe right now

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["total_wells"] == 3
    assert result["stats"]["matching_wells"] == 2  # w1 and w2 have GR
    assert result["stats"]["matching_curves"] == 3  # c1, c2, c4
    assert result["stats"]["total_curves"] == 4

    # Verify annotation
    gr_curves = [c for c in result["curves"] if c["curve_id"] == "c1"]
    assert len(gr_curves) == 1
    assert gr_curves[0]["satisfies_requirement"] is True

    nphi_curves = [c for c in result["curves"] if c["curve_id"] == "c3"]
    assert len(nphi_curves) == 1
    assert nphi_curves[0]["satisfies_requirement"] is False


def test_mnemonic_axis(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "mnemonic", "value": "GR"})
    assert result["stats"]["matching_curves"] == 3  # c1, c2, c4 have curve_name='GR'


def test_zones_with_overlap(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)
    _seed_zones(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    assert result["stats"]["total_zones"] == 2
    # Reservoir zone (100-200) overlaps with c1 (100-200) → satisfies
    reservoir = [z for z in result["zones"] if z["zone_name"] == "Reservoir"]
    assert len(reservoir) == 1
    assert reservoir[0]["satisfies_requirement"] is True


def test_curves_have_depth_range(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    c1 = next(c for c in result["curves"] if c["curve_id"] == "c1")
    assert c1["depth_min_md"] == 100.0
    assert c1["depth_max_md"] == 200.0


def test_zones_have_dataset_name(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)
    _seed_zones(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    z = result["zones"][0]
    assert z["zonation_dataset_name"] == "Zonation1"
