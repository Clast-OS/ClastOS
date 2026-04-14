from __future__ import annotations

import threading

from typing import Optional

from workflow.run_record import RunRecord


class WorkflowRunStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._records: dict[str, RunRecord] = {}

    def put(self, record: RunRecord) -> RunRecord:
        with self._lock:
            self._records[record.run_id] = record
            return record

    def get(self, run_id: str) -> Optional[RunRecord]:
        with self._lock:
            return self._records.get(run_id)


run_store = WorkflowRunStore()
