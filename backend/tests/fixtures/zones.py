import shutil
import uuid

import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema
from main import app


@pytest.fixture(scope="module")
def zones_template_project(tmp_path_factory: pytest.TempPathFactory) -> dict[str, str]:
    project_path = tmp_path_factory.mktemp("zones_template")
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path)); init_schema(conn, lightweight=True)
    user_id, project_id, well_id = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'machine', 'admin')", [user_id])
    conn.execute("INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Zones Project', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')", [project_id, user_id])
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'Well A', ?)", [well_id, project_id, user_id])
    conn.close()
    return {"db_path": str(db_path), "project_id": project_id, "well_id": well_id}


@pytest.fixture
def zones_project(tmp_path, zones_template_project: dict[str, str]) -> dict[str, str]:
    project_path = tmp_path / "zones_project"; project_path.mkdir()
    db_path = project_path / "project.duckdb"
    shutil.copy2(zones_template_project["db_path"], db_path)
    return {"db_path": str(db_path), "project_path": str(project_path), "project_id": zones_template_project["project_id"], "well_id": zones_template_project["well_id"]}


@pytest.fixture
def zones_client(zones_project: dict[str, str]) -> TestClient:
    with TestClient(app) as client:
        get_db.initialize(zones_project["db_path"])
        set_active_project(zones_project["project_id"], zones_project["project_path"], "Zones Project")
        yield client
    get_db.close()
