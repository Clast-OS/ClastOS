import pytest

from database.connection import get_db
from database.project_metadata import discover_projects, open_project


WAL_ERROR = (
    "Project database could not be opened because WAL recovery failed. "
    "Restore or remove the WAL before reopening."
)


def test_discover_projects_logs_sanitized_wal_failure(tmp_path, monkeypatch, capsys):
    broken = tmp_path / "broken"
    broken.mkdir()
    (broken / "project.duckdb").write_text("")
    monkeypatch.setattr(
        "database.project_metadata.open_project_database",
        lambda _path: (_ for _ in ()).throw(RuntimeError(WAL_ERROR)),
    )
    projects = discover_projects(str(tmp_path))
    out = capsys.readouterr().out
    assert projects == []
    assert WAL_ERROR in out
    assert "INTERNAL Error" not in out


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
    with pytest.raises(RuntimeError, match="WAL recovery failed"):
        open_project(str(project))
    assert get_db._db_path == previous_path
    get_db.close()
