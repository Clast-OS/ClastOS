"""Run-store persistence: put() writes through to DuckDB, get() survives a cold cache."""
from contextlib import contextmanager

import duckdb
import pytest

import database.connection as connection_module
from database.tables.workflow_run_records import create_workflow_run_records_table
from workflow.run_record import RunRecord
from workflow.store import WorkflowRunStore


class _FakeDb:
    def __init__(self, conn):
        self._conn = conn

    @contextmanager
    def locked_connection(self):
        yield self._conn


@pytest.fixture()
def persisted_store(monkeypatch):
    conn = duckdb.connect(":memory:")
    create_workflow_run_records_table(conn)
    monkeypatch.setattr(connection_module, "get_db", _FakeDb(conn))
    store = WorkflowRunStore()
    yield store
    conn.close()


def _record() -> RunRecord:
    return RunRecord(
        run_id="run-1",
        workflow_id=None,
        workflow_name="test flow",
        status="done",
        created_at=1700000000.0,
        finished_at=1700000001.0,
        spec_hash="abc",
        nodes=[],
    )


def test_put_persists_to_duckdb(persisted_store):
    persisted_store.put(_record())
    row = persisted_store._load("run-1")
    assert row is not None
    assert row.workflow_name == "test flow"
    assert row.status == "done"


def test_get_falls_back_to_table_after_cache_loss(persisted_store):
    persisted_store.put(_record())
    persisted_store._records.clear()
    loaded = persisted_store.get("run-1")
    assert loaded is not None
    assert loaded.run_id == "run-1"
    assert loaded.spec_hash == "abc"


def test_get_miss_returns_none(persisted_store):
    assert persisted_store.get("nope") is None


def test_db_failure_degrades_to_memory(monkeypatch):
    class _BrokenDb:
        @contextmanager
        def locked_connection(self):
            raise RuntimeError("db down")
            yield None

    monkeypatch.setattr(connection_module, "get_db", _BrokenDb())
    store = WorkflowRunStore()
    assert store.put(_record()).run_id == "run-1"
    assert store.get("run-1").workflow_name == "test flow"
    assert store.get("missing") is None
