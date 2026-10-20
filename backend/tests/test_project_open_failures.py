import pytest

from database.connection import get_db
from database.project_db_connect import ProjectLockedError, ProjectWalRecoveryError
from database.project_metadata import discover_projects, open_project


WAL_ERROR = (
    "This project did not close cleanly: its write-ahead log (WAL) could not "
    "be replayed. Recover the project to continue from its last checkpoint."
)
LOCK_ERROR = (
    "This project is already open in another ClastOS session (process 12345). "
    "Close that session and try again."
)


def test_discover_projects_logs_sanitized_wal_failure(tmp_path, monkeypatch, caplog):
    broken = tmp_path / "broken"
    broken.mkdir()
    (broken / "project.duckdb").write_text("")
    monkeypatch.setattr(
        "database.project_metadata.open_project_database",
        lambda _path: (_ for _ in ()).throw(RuntimeError(WAL_ERROR)),
    )
    projects = discover_projects(str(tmp_path))
    assert projects == []
    assert WAL_ERROR in caplog.text
    assert "INTERNAL Error" not in caplog.text


def test_open_project_surfaces_sanitized_wal_failure(tmp_path, monkeypatch):
    project = tmp_path / "broken"
    project.mkdir()
    (project / "project.duckdb").write_text("")
    get_db.close()
    previous_path = get_db._db_path
    monkeypatch.setattr(
        "database.connection.open_project_database",
        lambda _path, force=False: (_ for _ in ()).throw(RuntimeError(WAL_ERROR)),
    )
    with pytest.raises(RuntimeError, match="write-ahead log"):
        open_project(str(project))
    assert get_db._db_path == previous_path
    get_db.close()


def test_locked_project_returns_conflict_with_plain_english_detail(
    tmp_path, monkeypatch, api_client
):
    """A locked project is an actionable state, not an internal error."""
    project = tmp_path / "locked"
    project.mkdir()
    (project / "project.duckdb").write_text("")
    _patch_open_to_fail(
        monkeypatch,
        str(project / "project.duckdb"),
        ProjectLockedError(LOCK_ERROR, holder_pid=12345),
    )
    response = api_client.post(
        "/projects/open", json={"project_path": str(project)}
    )
    assert response.status_code == 409
    detail = response.json()["detail"]
    assert "already open in another ClastOS session" in detail
    # The user must never be told to delete a live write-ahead log.
    assert "remove the WAL" not in detail
    assert "Restore or remove" not in detail
    get_db.close()


def test_wal_recovery_failure_returns_actionable_detail(
    tmp_path, monkeypatch, api_client
):
    project = tmp_path / "wal"
    project.mkdir()
    (project / "project.duckdb").write_text("")
    _patch_open_to_fail(
        monkeypatch,
        str(project / "project.duckdb"),
        ProjectWalRecoveryError(WAL_ERROR),
    )
    response = api_client.post(
        "/projects/open", json={"project_path": str(project)}
    )
    assert response.status_code == 500
    detail = response.json()["detail"]
    assert "did not close cleanly" in detail
    assert "Internal server error" not in detail
    get_db.close()


def _patch_open_to_fail(monkeypatch, db_path: str, error: Exception) -> None:
    """Fail only for one project file, leaving app startup working."""
    from database.connection import open_project_database as real_open

    def _open(path: str, force: bool = False):
        if path == db_path:
            raise error
        return real_open(path, force=force)

    monkeypatch.setattr("database.connection.open_project_database", _open)
