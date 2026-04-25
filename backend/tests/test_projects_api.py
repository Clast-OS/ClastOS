from fastapi.testclient import TestClient

from database.connection import get_db
from database.schema import init_schema
from main import app


client = TestClient(app)


def test_get_wells_includes_active_project_id():
    get_db.initialize(":memory:", force=True)
    conn = get_db.get_connection()
    init_schema(conn, lightweight=True)
    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES "
        "('tester', 'test', 'test-mach', 'admin')"
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, "
        "unit_system, created_by, software_version) VALUES "
        "('project-1', 'Test Project', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )
    conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active) VALUES "
        "('well-1', 'Well-A', 'project-1', 'tester', TRUE)"
    )
    response = client.get("/projects/wells")
    assert response.status_code == 200
    payload = response.json()
    assert payload["project_id"] == "project-1"
    assert len(payload["wells"]) == 1
