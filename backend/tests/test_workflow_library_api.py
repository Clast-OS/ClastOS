from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema
from main import app


client = TestClient(app)


def seed_project() -> None:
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


def test_saved_workflow_roundtrip():
    seed_project()
    workflow = {"id": "wf-1", "name": "Workflow A", "nodes": [], "edges": []}
    saved = client.put(
        "/workflow/instances/wf-1",
        json={"workflow_id": "wf-1", "name": "Workflow A", "workflow_json": workflow},
    )
    assert saved.status_code == 200
    assert saved.json()["workflow_json"]["id"] == "wf-1"
    fetched = client.get("/workflow/instances/wf-1")
    assert fetched.status_code == 200
    assert fetched.json()["name"] == "Workflow A"


def test_projects_wells_includes_saved_workflows():
    seed_project()
    client.put(
        "/workflow/instances/wf-2",
        json={"workflow_id": "wf-2", "name": "Workflow B", "workflow_json": {"id": "wf-2", "nodes": [], "edges": []}},
    )
    response = client.get("/projects/wells")
    assert response.status_code == 200
    payload = response.json()
    assert payload["workflows"] == [
        {
            "workflow_id": "wf-2",
            "name": "Workflow B",
            "status": "saved",
            "created_at": payload["workflows"][0]["created_at"],
        }
    ]


def test_saved_workflow_delete_removes_it_from_project_listing():
    seed_project()
    client.put(
        "/workflow/instances/wf-3",
        json={"workflow_id": "wf-3", "name": "Workflow C", "workflow_json": {"id": "wf-3", "nodes": [], "edges": []}},
    )
    deleted = client.delete("/workflow/instances/wf-3")
    assert deleted.status_code == 200
    missing = client.get("/workflow/instances/wf-3")
    assert missing.status_code == 404
    response = client.get("/projects/wells")
    assert response.status_code == 200
    assert response.json()["workflows"] == []
