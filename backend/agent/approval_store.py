from __future__ import annotations

import threading
from typing import Optional

from .runtime_store import thread_store


class ApprovalStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._pending: dict[str, str] = {}  # approval_id -> thread_id

    def add(self, approval_id: str, thread_id: str) -> None:
        with self._lock:
            self._pending[approval_id] = thread_id
        thread_store.set_approval_id(thread_id, approval_id)

    def get_thread_id(self, approval_id: str) -> Optional[str]:
        with self._lock:
            thread_id = self._pending.get(approval_id)
        return thread_id or thread_store.find_thread_id_by_approval(approval_id)

    def remove(self, approval_id: str) -> None:
        with self._lock:
            self._pending.pop(approval_id, None)

    def clear(self) -> None:
        with self._lock:
            self._pending.clear()


approval_store = ApprovalStore()
