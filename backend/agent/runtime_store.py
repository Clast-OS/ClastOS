from __future__ import annotations

import threading
import time
import uuid
from typing import Any, Dict, Optional


class AgentThreadStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._threads: dict[str, dict[str, Any]] = {}

    def create(self, profile_id: str) -> dict[str, Any]:
        thread = {"thread_id": str(uuid.uuid4()), "profile_id": profile_id, "messages": [], "events": [], "created_at": time.time()}
        with self._lock:
            self._threads[thread["thread_id"]] = thread
        return thread

    def get(self, thread_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            return self._threads.get(thread_id)

    def event(self, thread_id: str, kind: str, payload: dict[str, Any]) -> None:
        with self._lock:
            self._threads[thread_id]["events"].append({"kind": kind, "payload": payload, "at": time.time()})


thread_store = AgentThreadStore()
