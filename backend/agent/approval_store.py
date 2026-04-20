from __future__ import annotations

import threading
from typing import Optional


class ApprovalStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._pending: dict[str, str] = {}  # approval_id -> thread_id

    def add(self, approval_id: str, thread_id: str) -> None:
        with self._lock:
            self._pending[approval_id] = thread_id

    def get_thread_id(self, approval_id: str) -> Optional[str]:
        with self._lock:
            return self._pending.get(approval_id)

    def remove(self, approval_id: str) -> None:
        with self._lock:
            self._pending.pop(approval_id, None)


approval_store = ApprovalStore()
