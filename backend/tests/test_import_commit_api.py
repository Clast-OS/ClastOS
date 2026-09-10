from __future__ import annotations

import duckdb

import pytest
from api.import_commit import ImportCommitRequest, commit_import
from database.schema import init_schema
from services.import_commit import db as import_db


class _Lock:
    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False


def test_commit_import_reuses_fingerprint_for_duplicate_rows(monkeypatch):
    conn = duckdb.connect(":memory:")
    init_schema(conn)
    monkeypatch.setattr(import_db.get_db, "get_connection", lambda: conn)
    monkeypatch.setattr(import_db.get_db, "locked_connection", lambda: _Lock())
    req = ImportCommitRequest(
        dataset_type="rca",
        file_name="rca.csv",
        columns=["Sample"],
        mapping=[{"source_column": "Sample"}],
        rows=[{"Sample": 1}],
    )

    first = commit_import(req)
    second = commit_import(req)

    assert "dataset_id" in first
    assert second["duplicate"] is True
    assert second["fingerprint_id"]


def test_failed_commit_rolls_back_dataset_and_fingerprint(monkeypatch):
    from fastapi import HTTPException

    import services.import_commit.commit_service as commit_service

    conn = duckdb.connect(":memory:")
    init_schema(conn)
    monkeypatch.setattr(import_db.get_db, "get_connection", lambda: conn)
    monkeypatch.setattr(import_db.get_db, "locked_connection", lambda: _Lock())

    def _boom(*args, **kwargs):
        raise RuntimeError("mid-commit failure")

    monkeypatch.setattr(commit_service, "commit_typed_rows", _boom)
    req = ImportCommitRequest(
        dataset_type="rca",
        file_name="rca.csv",
        columns=["Sample"],
        mapping=[{"source_column": "Sample"}],
        rows=[{"Sample": 1}],
        force=True,
    )
    with pytest.raises(HTTPException) as exc_info:
        commit_import(req)
    assert exc_info.value.status_code == 500
    assert exc_info.value.detail == "Internal server error"
    assert conn.execute("SELECT COUNT(*) FROM datasets").fetchone()[0] == 0
    assert conn.execute("SELECT COUNT(*) FROM file_fingerprints").fetchone()[0] == 0
