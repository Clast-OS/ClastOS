"""Regression: the background coverage backfill must not share get_db's connection.

One DuckDB connection cannot serve concurrent queries from multiple
threads — the process aborts natively (SIGABRT) instead of raising,
which killed full-suite workers at the backfill UPDATE. The background
worker must use a private connection to the project file.
"""
import duckdb

from database.connection import get_db
from services.coverage_backfill import backfill_in_background, backfill_missing_coverage
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _null_out_coverage() -> None:
    get_db.get_connection().execute(
        "UPDATE curves SET family = NULL, valid_count = NULL WHERE is_active = TRUE"
    )


def _null_count() -> int:
    return get_db.get_connection().execute(
        "SELECT COUNT(*) FROM curves WHERE is_active = TRUE AND family IS NULL"
    ).fetchone()[0]


def test_background_backfill_never_touches_shared_connection(workflow_client, monkeypatch):
    _null_out_coverage()
    assert _null_count() > 0

    def _boom(*_args, **_kwargs):
        raise AssertionError("background backfill must not use the shared connection")

    monkeypatch.setattr(get_db, "get_connection", _boom)
    monkeypatch.setattr(get_db, "locked_connection", _boom)
    thread = backfill_in_background(batch=100)
    thread.join(timeout=60)
    assert not thread.is_alive()
    monkeypatch.undo()
    assert _null_count() == 0


def test_background_backfill_skips_without_project_db(monkeypatch):
    monkeypatch.setattr(get_db, "_db_path", ":memory:")
    thread = backfill_in_background(batch=100)
    thread.join(timeout=60)
    assert not thread.is_alive()


def test_backfill_accepts_explicit_connection(workflow_client):
    _null_out_coverage()
    db_path = getattr(get_db, "_db_path")
    conn = duckdb.connect(db_path)
    try:
        result = backfill_missing_coverage(batch=100, conn=conn)
    finally:
        conn.close()
    assert result["filled"] > 0
    assert _null_count() == 0
