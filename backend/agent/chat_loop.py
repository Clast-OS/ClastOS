from __future__ import annotations
import asyncio
import threading
from database.connection_project import get_active_project
from pydantic_ai.tools import DeferredToolRequests
from .approval_store import approval_store
from .deps import AgentDeps
from .error_text import provider_error_text
from .runtime import load_messages, resume_turn, run_turn
from .runtime_store import thread_store
from .store import get_profile
_cancel: dict[str, threading.Event] = {}; _lock = threading.Lock()
class _Cancelled(Exception): ...
def _flag(thread_id: str) -> threading.Event:
    with _lock:
        return _cancel.setdefault(thread_id, threading.Event())
def cancel_thread(thread_id: str) -> None:
    _flag(thread_id).set()
def _clear_cancel(thread_id: str) -> None:
    with _lock: _cancel.pop(thread_id, None)
def _deps(thread_id: str) -> AgentDeps:
    active = get_active_project(); return AgentDeps(active.get("project_id"), {}, thread_id, active.get("project_path"))
def _remember(thread: dict, profile: dict, result) -> None:
    thread["_profile"] = profile
    thread_store.set_model_messages(thread["thread_id"], result.all_messages())
async def _push(thread_id: str, kind: str, payload: dict) -> None:
    if _flag(thread_id).is_set():
        raise _Cancelled()
    thread_store.event(thread_id, kind, payload)
    if kind == "approval_required" and payload.get("approval_id"):
        approval_store.add(payload["approval_id"], thread_id)
    if kind == "assistant" and payload.get("content"):
        thread_store.append_message(thread_id, {"role": "assistant", "content": payload["content"]})
        if not (thread_store.get(thread_id) or {}).get("title"):
            thread_store.set_title(thread_id, payload["content"][:60].replace("\n", " "))

def _run_async(thread_id: str, profile: dict, message: str | None, approved: bool | None) -> None:
    thread = thread_store.get(thread_id) or thread_store.create(profile["id"], thread_id)
    history = load_messages(thread_store.get_model_messages_json(thread_id))
    push = lambda kind, payload: _push(thread_id, kind, payload)
    try:
        deps = _deps(thread_id)
        runner = run_turn(profile, message, deps, push, history=history) if message is not None else resume_turn(
            profile, deps, push, approval_id=thread["_approval_id"], approved=approved, history=history,
        )
        result = asyncio.run(runner)
        _remember(thread, profile, result)
        if isinstance(result.output, DeferredToolRequests): return
        thread_store.set_approval_id(thread_id, None)
        thread_store.set_done(thread_id)
    except _Cancelled:
        thread_store.set_approval_id(thread_id, None)
        thread_store.event(thread_id, "cancelled", {})
        thread_store.set_done(thread_id)
        thread_store.event(thread_id, "done", {})
    except Exception as exc:
        thread_store.set_approval_id(thread_id, None)
        thread_store.event(thread_id, "error", {"message": provider_error_text(exc)})
        thread_store.set_done(thread_id)
        thread_store.event(thread_id, "done", {})
    finally:
        _clear_cancel(thread_id)
def run_in_thread(profile: dict, thread_id: str, message: str) -> None:
    thread_store.get(thread_id) or thread_store.create(profile["id"], thread_id); _clear_cancel(thread_id)
    thread_store.reset_done(thread_id)
    thread_store.append_message(thread_id, {"role": "user", "content": message})
    thread_store.event(thread_id, "user", {"content": message})
    threading.Thread(target=_run_async, args=(thread_id, profile, message, None), daemon=True).start()
def resume_in_thread(thread_id: str, approved: bool) -> None:
    thread = thread_store.get(thread_id)
    if not thread: return
    for _ in range(50):
        if thread_store.get_model_messages_json(thread_id): break
        threading.Event().wait(0.01)
    thread_store.reset_done(thread_id)
    _clear_cancel(thread_id); profile = thread.get("_profile") or get_profile(thread["profile_id"])
    threading.Thread(target=_run_async, args=(thread_id, profile, None, approved), daemon=True).start()
