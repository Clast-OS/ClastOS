import uuid

import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema
from main import app
from tests.crossplot_fixtures import build_curve_ids, insert_aliases, insert_all_curve_data, insert_all_curves


@pytest.fixture(scope="module")
def seeded_crossplot_project(tmp_path_factory: pytest.TempPathFactory) -> dict[str, str]:
    project_path = tmp_path_factory.mktemp("crossplot_project")
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path)); init_schema(conn, lightweight=True); get_db.initialize(str(db_path))
    user_id, project_id = str(uuid.uuid4()), str(uuid.uuid4())
    well_id, well2_id = str(uuid.uuid4()), str(uuid.uuid4())
    dataset_id, dataset2_id = str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'test-machine', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Crossplot Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')", [project_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, '15/9-19', ?), (?, ?, '31/2-7', ?)", [well_id, project_id, user_id, well2_id, project_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'Raw LAS', 'raw', 100.0, 102.0, 'MD', ?), (?, ?, 'Run 2', 'raw', 100.0, 102.0, 'MD', ?)", [dataset_id, well_id, user_id, dataset2_id, well2_id, user_id])
    curve_ids = build_curve_ids()
    insert_all_curves(conn, curve_ids, well_id, well2_id, dataset_id, dataset2_id, user_id)
    insert_all_curve_data(conn, curve_ids); insert_aliases(conn)
    set_active_project(project_id, str(project_path), "Crossplot Project")
    yield {"project_id": project_id, "project_path": str(project_path), "well_id": well_id, "well2_id": well2_id, "dataset_id": dataset_id, "dataset2_id": dataset2_id, "curve_ids": curve_ids, "user_id": user_id}
    conn.close(); get_db.close()


@pytest.fixture(scope="module")
def crossplot_client(seeded_crossplot_project: dict[str, str]) -> TestClient:
    with TestClient(app) as test_client:
        get_db.initialize(f"{seeded_crossplot_project['project_path']}/project.duckdb")
        set_active_project(seeded_crossplot_project["project_id"], seeded_crossplot_project["project_path"], "Crossplot Project")
        yield test_client
