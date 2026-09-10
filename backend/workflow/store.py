from __future__ import annotations

import json
import threading

from typing import Optional

from workflow.run_record import RunRecord


class WorkflowRunStore:
    """Run history: in-memory dict as read cache, DuckDB as durable store.

    put() writes through to workflow_run_records; get() falls back to the
    table on a cache miss so history survives backend restarts. A DB
    failure degrades to memory-only behavior rather than failing the run.
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._records: dict[str, RunRecord] = {}

    def put(self, record: RunRecord) -> RunRecord:
        with self._lock:
            self._records[record.run_id] = record
        self._persist(record)
        return record

    def get(self, run_id: str) -> Optional[RunRecord]:
        with self._lock:
            record = self._records.get(run_id)
        if record is None:
            record = self._load(run_id)
            if record is not None:
                with self._lock:
                    self._records[run_id] = record
        return record

    def _persist(self, record: RunRecord) -> None:
        try:
            from database.connection import get_db
            payload = json.dumps(record.model_dump(mode="json"), default=str)
            with get_db.locked_connection() as conn:
                conn.execute(
                    "INSERT OR REPLACE INTO workflow_run_records "
                    "(run_id, workflow_id, workflow_name, status, "
                    "created_at, finished_at, spec_hash, record_json) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    [
                        record.run_id, record.workflow_id, record.workflow_name,
                        record.status, record.created_at, record.finished_at,
                        record.spec_hash, payload,
                    ],
                )
        except Exception:
            pass

    def _load(self, run_id: str) -> Optional[RunRecord]:
        try:
            from database.connection import get_db
            with get_db.locked_connection() as conn:
                row = conn.execute(
                    "SELECT record_json FROM workflow_run_records WHERE run_id = ?",
                    [run_id],
                ).fetchone()
            if row is None:
                return None
            return RunRecord(**json.loads(row[0]))
        except Exception:
            return None


run_store = WorkflowRunStore()
