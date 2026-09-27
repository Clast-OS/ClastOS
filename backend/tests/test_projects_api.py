from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import get_active_project, set_active_project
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


def _seed_open_project():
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
    set_active_project("project-1", "/tmp/project-1", "Test Project")


def test_close_clears_active_project():
    _seed_open_project()
    assert get_active_project().get("project_id") == "project-1"
    assert client.post("/projects/close").status_code == 200
    assert get_active_project().get("project_id") is None
    payload = client.get("/projects/wells").json()
    assert payload["project_id"] is None
    assert payload["wells"] == []


def test_canvas_write_after_close_reports_no_project():
    _seed_open_project()
    client.post("/projects/close")
    response = client.put(
        "/canvases/11111111-1111-1111-1111-111111111111",
        json={"name": "Ghost", "canvas_json": {}},
    )
    assert response.status_code == 400
    assert "No project is open" in response.json()["detail"]


def test_agent_close_tool_clears_active_project():
    from tests.agent_tool_runtime import invoke_tool

    _seed_open_project()
    assert invoke_tool("close_project", {})["status"] == "success"
    assert get_active_project().get("project_id") is None
