"""Slash commands, crossplot index, and /projects/wells stay in-project."""
import duckdb
import pytest

from agent.slash_dispatch import dispatch_slash
from agent.slash_index import command_index
from database.connection_project import get_active_project, set_active_project
from database.schema import init_schema
from ontology import resolve_project_id
from tests.workflow_fixtures import workflow_client  # noqa: F401


@pytest.fixture
def two_projects():
    c = duckdb.connect()
    init_schema(c, lightweight=True)
    c.execute(
        "INSERT INTO users (user_id, username, machine_name, role)"
        " VALUES ('tester', 'test', 'test-mach', 'admin')"
    )
    c.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES ('p1', 'P1', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0'),"
        " ('p2', 'P2', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )
    c.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w1', 'Well-A', 'p1', 'tester', TRUE),"
        " ('w9', 'Well-Z', 'p2', 'tester', TRUE)"
    )
    c.execute(
        "INSERT INTO datasets (dataset_id, dataset_name, dataset_type, well_id,"
        " depth_type, loaded_by) VALUES ('d1', 'Raw-A', 'las', 'w1', 'MD', 'tester'),"
        " ('d9', 'Raw-Z', 'las', 'w9', 'MD', 'tester')"
    )
    c.execute(
        "INSERT INTO curves (curve_id, curve_name, curve_type, unit, depth_from,"
        " depth_to, point_count, well_id, dataset_id, measurement, loaded_by)"
        " VALUES ('c1', 'GR', 'raw', 'GAPI', 100.0, 200.0, 10, 'w1', 'd1',"
        " 'gamma_ray', 'tester'), ('c9', 'GR', 'raw', 'GAPI', 100.0, 200.0, 10,"
        " 'w9', 'd9', 'gamma_ray', 'tester')"
    )
    prev = dict(get_active_project())
    set_active_project("p1", "/tmp/p1", "P1")
    yield c
    c.close()
    set_active_project(
        prev.get("project_id"), prev.get("project_path"), prev.get("project_name")
    )


def test_resolve_project_id_prefers_active(two_projects: duckdb.DuckDBPyConnection) -> None:
    assert resolve_project_id(two_projects) == "p1"
    assert resolve_project_id(two_projects, "p2") == "p2"
    with pytest.raises(ValueError, match="not in the open database"):
        resolve_project_id(two_projects, "missing")


def test_resolve_project_id_falls_back_to_sole_project(
    two_projects: duckdb.DuckDBPyConnection,
) -> None:
    two_projects.execute("DELETE FROM curves WHERE curve_id = 'c9'")
    two_projects.execute("DELETE FROM datasets WHERE dataset_id = 'd9'")
    two_projects.execute("DELETE FROM wells WHERE project_id = 'p2'")
    two_projects.execute("DELETE FROM projects WHERE project_id = 'p2'")
    prev = dict(get_active_project())
    set_active_project(None, None, None)
    try:
        assert resolve_project_id(two_projects) == "p1"
    finally:
        set_active_project(
            prev.get("project_id"), prev.get("project_path"), prev.get("project_name")
        )


def test_slash_wells_stays_in_project(two_projects: duckdb.DuckDBPyConnection) -> None:
    result = dispatch_slash(two_projects, "/wells")
    assert result["status"] == "done"
    names = [w["well_name"] for w in result["tool_result"]["wells"]]
    assert names == ["Well-A"]


def test_slash_well_lookup_ignores_foreign_project(
    two_projects: duckdb.DuckDBPyConnection,
) -> None:
    assert dispatch_slash(two_projects, "/well Well-A")["status"] == "done"
    assert dispatch_slash(two_projects, "/well Well-Z")["status"] == "not_found"
    assert dispatch_slash(two_projects, "/dataset Raw-Z")["status"] == "not_found"


def test_command_index_lists_only_active_project_objects(
    two_projects: duckdb.DuckDBPyConnection,
) -> None:
    triggers = {item["trigger"] for item in command_index(two_projects)}
    assert "/well Well-A" in triggers
    assert "/dataset Raw-A" in triggers
    assert "/well Well-Z" not in triggers
    assert "/dataset Raw-Z" not in triggers


def test_crossplot_well_index_matches_list_wells(workflow_client) -> None:
    from agent.tools.crossplot_support import well_index
    from database.connection import get_db
    from tests.agent_tool_runtime import invoke_tool

    by_well, by_dataset = well_index()
    listed = {w["well_id"] for w in invoke_tool("list_wells", {})["wells"]}
    assert set(by_well) == listed
    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES ('p2', 'P2', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w9', 'Well-Z', 'p2', ?, TRUE)",
        [user_id],
    )
    try:
        assert "w9" not in well_index()[0]
    finally:
        conn.execute("DELETE FROM wells WHERE well_id = 'w9'")
        conn.execute("DELETE FROM projects WHERE project_id = 'p2'")


def test_projects_wells_endpoint_is_scoped(workflow_client) -> None:
    from fastapi.testclient import TestClient

    from database.connection import get_db
    from main import app

    conn = get_db.get_connection()
    user_id = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES ('p2', 'P2', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w9', 'Well-Z', 'p2', ?, TRUE)",
        [user_id],
    )
    try:
        payload = TestClient(app).get("/projects/wells").json()
        assert payload["project_id"] != "p2"
        assert "Well-Z" not in [w["well_name"] for w in payload["wells"]]
    finally:
        conn.execute("DELETE FROM wells WHERE well_id = 'w9'")
        conn.execute("DELETE FROM projects WHERE project_id = 'p2'")
