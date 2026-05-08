import duckdb
import pytest
from fastapi.testclient import TestClient

from database.connection import get_db
from database.connection_project import set_active_project
from database.schema import init_schema
from main import app
from tests.factories import ProjectFactory, UserFactory


@pytest.fixture(scope="module")
def seeded_canvas_project(tmp_path_factory: pytest.TempPathFactory) -> dict[str, str]:
    project_path = tmp_path_factory.mktemp("canvas_project")
    db_path = project_path / "project.duckdb"
    conn = duckdb.connect(str(db_path)); init_schema(conn, lightweight=True); get_db.initialize(str(db_path))
    user = UserFactory.create(conn, username="tester", machine_name="machine")
    project = ProjectFactory.create(conn, project_name="Canvas Project", created_by=user["user_id"])
    set_active_project(project["project_id"], str(project_path), "Canvas Project")
    yield {"db_path": str(db_path), "project_id": project["project_id"], "project_path": str(project_path)}
    conn.close(); get_db.close()


@pytest.fixture(scope="module")
def canvas_client(seeded_canvas_project: dict[str, str]) -> TestClient:
    with TestClient(app) as test_client:
        get_db.initialize(seeded_canvas_project["db_path"])
        set_active_project(seeded_canvas_project["project_id"], seeded_canvas_project["project_path"], "Canvas Project")
        yield test_client


@pytest.fixture
def canvas_db_transaction(seeded_canvas_project: dict[str, str]):
    conn = get_db.get_connection(); conn.execute("BEGIN")
    try:
        yield conn
    finally:
        conn.execute("ROLLBACK")
