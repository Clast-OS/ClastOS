import uuid

import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema
from main import app


@pytest.fixture(scope="module")
def seeded_curves_project(tmp_path_factory: pytest.TempPathFactory) -> dict[str, str]:
    project_path = tmp_path_factory.mktemp("curve_project")
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path)); init_schema(conn, lightweight=True); get_db.initialize(str(db_path))
    user_id, project_id = str(uuid.uuid4()), str(uuid.uuid4())
    well_id, dataset_id = str(uuid.uuid4()), str(uuid.uuid4())
    gr_curve_id, rhob_curve_id = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'test-machine', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Curve Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')", [project_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, '15/9-19', ?)", [well_id, project_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, '15-9-19_SR_COMP.LAS', 'raw', 100.0, 104.5, 'MD', ?)", [dataset_id, well_id, user_id])
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by) VALUES (?, ?, ?, 'GR', 'GR', 'raw', 'GAPI', 'GAPI', 100.0, 104.5, 10, 10.0, 95.0, 47.5, ?), (?, ?, ?, 'RHOB', 'RHOB', 'raw', 'G/C3', 'G/C3', 100.0, 104.5, 3, 2.2, 2.4, 2.3, ?)", [gr_curve_id, dataset_id, well_id, user_id, rhob_curve_id, dataset_id, well_id, user_id])
    for depth, value, qf in [(100.0, 10.0, 0), (100.5, 60.0, 0), (101.0, None, 3), (101.5, 25.0, 0), (102.0, 95.0, 0), (102.5, 15.0, 0), (103.0, 80.0, 0), (103.5, None, 3), (104.0, 55.0, 0), (104.5, 30.0, 0)]:
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'GAPI', ?)", [gr_curve_id, depth, depth, value, value, qf])
    for depth, value, qf in [(100.0, 2.2, 0), (102.0, 2.3, 0), (104.0, 2.4, 0)]:
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'G/C3', ?)", [rhob_curve_id, depth, depth, value, value, qf])
    set_active_project(project_id, str(project_path), "Curve Project")
    yield {"db_path": str(db_path), "project_id": project_id, "project_path": str(project_path), "well_id": well_id, "gr_curve_id": gr_curve_id}
    conn.close(); get_db.close()


@pytest.fixture(scope="module")
def curves_client(seeded_curves_project: dict[str, str]) -> TestClient:
    with TestClient(app) as test_client:
        get_db.initialize(seeded_curves_project["db_path"])
        set_active_project(seeded_curves_project["project_id"], seeded_curves_project["project_path"], "Curve Project")
        yield test_client
