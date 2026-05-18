from __future__ import annotations

import json

from agent.error_text import provider_error_text
from agent.runtime_store import thread_store
from agent.slash_dispatch import dispatch_slash
from database.connection import get_db
from database.connection_project import get_active_project


def run_slash_in_thread(profile_id: str, thread_id: str, message: str) -> None:
    active = get_active_project()
    project_id = active.get("project_id", "")
    thread_store.get(thread_id) or thread_store.create(profile_id, thread_id, project_id=project_id)
    thread_store.reset_done(thread_id)
    _user(thread_id, message)
    try:
        with get_db.locked_connection() as conn:
            result = dispatch_slash(conn, message)
        _tool(thread_id, result)
        _assistant(thread_id, result.get("assistant") or "Command complete.")
    except Exception as exc:
        thread_store.event(thread_id, "error", {"message": provider_error_text(exc)})
    finally:
        thread_store.set_done(thread_id)
        thread_store.event(thread_id, "done", {})


def _user(thread_id: str, message: str) -> None:
    thread_store.append_message(thread_id, {"role": "user", "content": message})
    thread_store.event(thread_id, "user", {"content": message})


def _tool(thread_id: str, result: dict) -> None:
    name = result.get("tool_name")
    if not name:
        return
    payload = {
        "tool_call_id": f"slash:{thread_id}",
        "name": name,
        "status": "completed" if result.get("status") == "done" else "error",
        "content": json.dumps(result.get("tool_result") or result, default=str),
    }
    thread_store.event(thread_id, "tool", payload)


def _assistant(thread_id: str, content: str) -> None:
    thread_store.append_message(thread_id, {"role": "assistant", "content": content})
    thread_store.event(thread_id, "assistant", {"content": content})
    thread = thread_store.get(thread_id) or {}
    if not thread.get("title"):
        thread_store.set_title(thread_id, content[:60].replace("\n", " "))
