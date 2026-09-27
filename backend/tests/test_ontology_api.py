"""Ontology API over real DuckDB via TestClient."""
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema
from main import app

client = TestClient(app)


def _seed() -> None:
    get_db.initialize(":memory:", force=True)
    conn = get_db.get_connection()
    init_schema(conn, lightweight=True)
    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role)"
        " VALUES ('tester', 'test', 'test-mach', 'admin')"
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES ('project-1', 'P1', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )
    conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('well-1', 'Well-A', 'project-1', 'tester', TRUE)"
    )
    set_active_project("project-1", "/tmp/project-1", "P1")


def test_types_lists_ontology() -> None:
    response = client.get("/ontology/types")
    assert response.status_code == 200
    payload = response.json()
    assert "well" in [t["name"] for t in payload["object_types"]]


def test_search_and_get_and_links() -> None:
    _seed()
    search = client.get("/ontology/search", params={"object_type": "well", "query": "Well-A"})
    assert search.status_code == 200
    assert search.json()["project_id"] == "project-1"
    assert len(search.json()["objects"]) == 1

    one = client.get("/ontology/objects/well/well-1")
    assert one.status_code == 200
    assert one.json()["object"]["label"] == "Well-A"

    links = client.get(
        "/ontology/links", params={"object_type": "well", "object_id": "well-1"}
    )
    assert links.status_code == 200
    assert links.json()["links"] == []

    missing = client.get("/ontology/objects/well/unknown")
    assert missing.status_code == 404

    bad = client.get("/ontology/search", params={"object_type": "nope"})
    assert bad.status_code == 400
