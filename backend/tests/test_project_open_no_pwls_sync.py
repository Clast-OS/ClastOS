from fastapi import FastAPI
from fastapi.testclient import TestClient

from api import projects as projects_module
from services import curve_service as curve_service_module


class _Conn:
    def execute(self, *_a, **_k):
        return type("Rows", (), {"fetchone": lambda _s: ("p1", "P")})()


class _Lock:
    def __enter__(self):
        return None

    def __exit__(self, *_a):
        return None


def test_projects_open_does_not_start_pwls_sync(monkeypatch):
    monkeypatch.setattr(projects_module, "open_project", lambda _p, force=False: {"name": "P"})
    monkeypatch.setattr(projects_module.get_db, "get_connection", lambda: _Conn())
    monkeypatch.setattr(projects_module, "get_project_id_and_name", lambda _c: ("p1", "P"))
    monkeypatch.setattr(projects_module, "set_active_project", lambda *_a: None)
    called = {"value": False}
    monkeypatch.setattr(
        projects_module, "sync_pwls_in_background",
        lambda *_a: called.__setitem__("value", True), raising=False,
    )
    app = FastAPI()
    app.include_router(projects_module.router)
    with TestClient(app) as client:
        response = client.post("/projects/open", json={"project_path": "/tmp/demo"})
    assert response.status_code == 200
    assert called["value"] is False


def test_open_project_skips_cleanup_on_open(monkeypatch, tmp_path):
    project = tmp_path / "project"
    project.mkdir()
    (project / "project.duckdb").write_text("")
    monkeypatch.setattr("database.project_metadata.get_db.initialize", lambda _p, force=False: None)
    monkeypatch.setattr("database.project_metadata.get_project_metadata", lambda _p: {"name": "P"})
    called = {"value": False}
    monkeypatch.setattr(
        "database.project_metadata.cleanup_empty_datasets",
        lambda _c: called.__setitem__("value", True),
    )
    from database.project_metadata import open_project
    assert open_project(str(project)) == {"name": "P"}
    assert called["value"] is False


def test_set_active_project_from_path_skips_pwls_sync(monkeypatch, tmp_path):
    project = tmp_path / "project"
    project.mkdir()
    (project / "project.duckdb").write_text("")
    monkeypatch.setattr(curve_service_module.get_db, "locked_connection", lambda: _Lock())
    monkeypatch.setattr(curve_service_module.get_db, "initialize", lambda _p: None)
    monkeypatch.setattr(curve_service_module.get_db, "get_connection", lambda: _Conn())
    pid, name = curve_service_module.set_active_project_from_path(str(project))
    assert (pid, name) == ("p1", "P")
