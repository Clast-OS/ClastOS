from __future__ import annotations

import json
import sqlite3
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, Optional

from .paths import agent_db_path


class AgentThreadStore:
    """Persistent thread store backed by SQLite.

    Threads, messages, and events survive process restarts.
    In-memory dicts are used as a write-through cache so SSE polling
    remains fast without DB reads on every tick.
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._threads: dict[str, dict[str, Any]] = {}
        self._db_path = agent_db_path()
        self._init_db()
        self._load_threads()

    # ── DB bootstrap ─────────────────────────────────────────────────────────

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript("""
                CREATE TABLE IF NOT EXISTS agent_threads (
                    thread_id TEXT PRIMARY KEY,
                    profile_id TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    title TEXT DEFAULT ''
                );
                CREATE TABLE IF NOT EXISTS agent_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    thread_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    seq INTEGER NOT NULL
                );
                CREATE TABLE IF NOT EXISTS agent_events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    thread_id TEXT NOT NULL,
                    kind TEXT NOT NULL,
                    payload TEXT NOT NULL,
                    at REAL NOT NULL
                );
            """)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self._db_path), check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn

    def _load_threads(self) -> None:
        """Warm the in-memory cache from DB on startup."""
        try:
            with self._connect() as conn:
                rows = conn.execute(
                    "SELECT thread_id, profile_id, created_at, title FROM agent_threads ORDER BY created_at DESC LIMIT 200"
                ).fetchall()
                for row in rows:
                    tid = row["thread_id"]
                    msg_rows = conn.execute(
                        "SELECT role, content FROM agent_messages WHERE thread_id = ? ORDER BY seq",
                        [tid],
                    ).fetchall()
                    ev_rows = conn.execute(
                        "SELECT kind, payload, at FROM agent_events WHERE thread_id = ? ORDER BY id",
                        [tid],
                    ).fetchall()
                    self._threads[tid] = {
                        "thread_id": tid,
                        "profile_id": row["profile_id"],
                        "title": row["title"] or "",
                        "created_at": row["created_at"],
                        "messages": [json.loads(r["content"]) for r in msg_rows],
                        "events": [{"kind": r["kind"], "payload": json.loads(r["payload"]), "at": r["at"]} for r in ev_rows],
                        "_done": True,  # persisted threads are already done
                    }
        except Exception:
            pass

    # ── Public API ────────────────────────────────────────────────────────────

    def create(self, profile_id: str, thread_id: Optional[str] = None) -> dict[str, Any]:
        tid = thread_id or str(uuid.uuid4())
        now = time.time()
        thread: dict[str, Any] = {
            "thread_id": tid,
            "profile_id": profile_id,
            "title": "",
            "messages": [],
            "events": [],
            "_done": False,
            "created_at": now,
        }
        with self._lock:
            self._threads[tid] = thread
        try:
            with self._connect() as conn:
                conn.execute(
                    "INSERT OR REPLACE INTO agent_threads (thread_id, profile_id, created_at, title) VALUES (?, ?, ?, ?)",
                    [tid, profile_id, now, ""],
                )
        except Exception:
            pass
        return thread

    def get(self, thread_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            return self._threads.get(thread_id)

    def list_threads(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._lock:
            threads = sorted(self._threads.values(), key=lambda t: t.get("created_at", 0), reverse=True)
            return [
                {
                    "thread_id": t["thread_id"],
                    "profile_id": t["profile_id"],
                    "title": t.get("title") or "",
                    "created_at": t.get("created_at", 0),
                }
                for t in threads[:limit]
            ]

    def event(self, thread_id: str, kind: str, payload: dict[str, Any]) -> None:
        now = time.time()
        with self._lock:
            thread = self._threads.get(thread_id)
            if thread is not None:
                thread["events"].append({"kind": kind, "payload": payload, "at": now})
        try:
            with self._connect() as conn:
                conn.execute(
                    "INSERT INTO agent_events (thread_id, kind, payload, at) VALUES (?, ?, ?, ?)",
                    [thread_id, kind, json.dumps(payload), now],
                )
        except Exception:
            pass

    def append_message(self, thread_id: str, message: dict[str, Any]) -> None:
        with self._lock:
            thread = self._threads.get(thread_id)
            if thread is None:
                return
            seq = len(thread["messages"])
            thread["messages"].append(message)
        try:
            with self._connect() as conn:
                conn.execute(
                    "INSERT INTO agent_messages (thread_id, role, content, seq) VALUES (?, ?, ?, ?)",
                    [thread_id, message.get("role", ""), json.dumps(message), seq],
                )
        except Exception:
            pass

    def set_done(self, thread_id: str) -> None:
        with self._lock:
            thread = self._threads.get(thread_id)
            if thread is not None:
                thread["_done"] = True

    def set_title(self, thread_id: str, title: str) -> None:
        with self._lock:
            thread = self._threads.get(thread_id)
            if thread is not None:
                thread["title"] = title
        try:
            with self._connect() as conn:
                conn.execute("UPDATE agent_threads SET title = ? WHERE thread_id = ?", [title, thread_id])
        except Exception:
            pass

    def get_messages(self, thread_id: str) -> list[dict[str, Any]]:
        with self._lock:
            thread = self._threads.get(thread_id)
            return list(thread["messages"]) if thread else []

    def delete_thread(self, thread_id: str) -> None:
        with self._lock:
            self._threads.pop(thread_id, None)
        try:
            with self._connect() as conn:
                conn.execute("DELETE FROM agent_threads WHERE thread_id = ?", [thread_id])
                conn.execute("DELETE FROM agent_messages WHERE thread_id = ?", [thread_id])
                conn.execute("DELETE FROM agent_events WHERE thread_id = ?", [thread_id])
        except Exception:
            pass


thread_store = AgentThreadStore()
