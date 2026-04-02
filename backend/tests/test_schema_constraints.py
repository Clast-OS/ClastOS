"""Tests for schema constraints and audit log."""
import uuid
import pytest
import duckdb
from database.connection import get_db
from database.schema import init_schema


@pytest.fixture
def db_conn():
    get_db.initialize(':memory:')
    conn = get_db.get_connection()
    init_schema(conn)
    yield conn
    get_db.close()


def test_audit_log_structure(db_conn):
    user_id = str(uuid.uuid4())
    db_conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'testuser', 'testmac', 'admin')", [user_id])
    log_id = str(uuid.uuid4())
    db_conn.execute("INSERT INTO audit_log (log_id, user_id, username, action_type, object_type, object_id, object_name, description) VALUES (?, ?, 'testuser', 'test', 'test', 'test', 'test', 'test')", [log_id, user_id])
    res = db_conn.execute("SELECT action_type FROM audit_log WHERE log_id = ?", [log_id]).fetchone()
    assert res[0] == 'test'


def test_curve_data_pk_constraint(db_conn):
    user_id = str(uuid.uuid4())
    db_conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'u', 'm', 'admin')", [user_id])
    proj_id = str(uuid.uuid4())
    db_conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'p', '4326', 'KB', 'm', ?, '1.0')", [proj_id, user_id])
    well_id = str(uuid.uuid4())
    db_conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'w', ?)", [well_id, proj_id, user_id])
    ds_id = str(uuid.uuid4())
    db_conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, loaded_by) VALUES (?, ?, 'd', 'raw', 'MD', ?)", [ds_id, well_id, user_id])
    curve_id = str(uuid.uuid4())
    db_conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, loaded_by) VALUES (?, ?, ?, 'GR', 'raw', 'gAPI', 0, 100, 10, ?)", [curve_id, ds_id, well_id, user_id])
    db_conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 50.0, 50.0, 'm', 0)", [curve_id])
    with pytest.raises(duckdb.ConstraintException):
        db_conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100.0, 100.0, 60.0, 60.0, 'm', 0)", [curve_id])
