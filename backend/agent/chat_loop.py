from __future__ import annotations
import asyncio
import logging
import threading
from pydantic_ai.tools import DeferredToolRequests
from .agent_builder import load_messages
from .approval_store import approval_store
from .chat_helpers import (
    _Cancelled, build_deps, cancel_flag, clear_cancel, finish_thread,
    push_event, remember, store_assistant_embedding, store_embedding,
)
from .error_text import provider_error_text
from .runtime import resume_turn, run_turn
from .runtime_store import thread_store
from .store import get_profile

logger = logging.getLogger(__name__)


def cancel_thread(thread_id: str) -> None:
    cancel_flag(thread_id).set()


def _run_async(thread_id, profile, message, approved, tools=None):
    from database.connection_project import get_active_project
    active = get_active_project()
    thread = thread_store.get(thread_id) or thread_store.create(profile["id"], thread_id, project_id=active.get("project_id", ""))
    history = load_messages(thread_store.get_model_messages_json(thread_id))
    push = lambda k, p: push_event(thread_store, approval_store, cancel_flag, thread_id, k, p)
    logger.info("[thread=%s] start | profile=%s | message=%s", thread_id[:8], profile.get("name", "?"), (message or "")[:80])
    try:
        if profile.get("provider_kind") == "llama_cpp" and profile.get("auto_start"):
            try:
                from .local_server import ensure_local_server

                push("status", {"message": "Starting local model server…"})
                ensure_local_server(profile)
            except Exception as exc:
                finish_thread(thread_store, thread_id, "error", {"message": provider_error_text(exc)})
                return
        deps = build_deps(thread_id, profile)
        runner = run_turn(profile, message, deps, push, history=history, tools=tools) if message is not None else resume_turn(
            profile, deps, push, approval_id=thread["_approval_id"], approved=approved, history=history,
        )
        result = asyncio.run(runner)
        if result is None:
            store_embedding(thread_id, deps.project_id, message or "", profile)
            thread_store.set_approval_id(thread_id, None)
            thread_store.set_done(thread_id)
            logger.info("[thread=%s] done", thread_id[:8])
            return
        remember(thread, profile, result)
        store_embedding(thread_id, deps.project_id, message or "", profile)
        store_assistant_embedding(thread_id, deps.project_id, result, profile)
        if isinstance(result.output, DeferredToolRequests):
            logger.info("[thread=%s] awaiting_approval", thread_id[:8])
            return
        thread_store.set_approval_id(thread_id, None)
        thread_store.set_done(thread_id)
        logger.info("[thread=%s] done", thread_id[:8])
    except _Cancelled:
        finish_thread(thread_store, thread_id, "cancelled")
    except Exception as exc:
        logger.warning("[thread=%s] error | %s", thread_id[:8], str(exc)[:200])
        finish_thread(thread_store, thread_id, "error", {"message": provider_error_text(exc)})
    finally:
        clear_cancel(thread_id)


def run_in_thread(profile, thread_id, message):
    from database.connection_project import get_active_project
    active = get_active_project()
    thread_store.get(thread_id) or thread_store.create(profile["id"], thread_id, project_id=active.get("project_id", ""))
    clear_cancel(thread_id)
    thread_store.reset_done(thread_id)
    thread_store.append_message(thread_id, {"role": "user", "content": message})
    thread_store.event(thread_id, "user", {"content": message})
    threading.Thread(target=_run_async, args=(thread_id, profile, message, None), daemon=True).start()


def resume_in_thread(thread_id, approved):
    thread = thread_store.get(thread_id)
    if not thread:
        return
    for _ in range(50):
        if thread_store.get_model_messages_json(thread_id):
            break
        threading.Event().wait(0.01)
    thread_store.reset_done(thread_id)
    clear_cancel(thread_id)
    profile = thread.get("_profile") or get_profile(thread["profile_id"])
    threading.Thread(target=_run_async, args=(thread_id, profile, None, approved), daemon=True).start()
