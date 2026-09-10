import logging, threading
from database.connection_project import get_active_project
from .deps import AgentDeps
from .runtime_store import thread_store
logger = logging.getLogger(__name__)
_cancel: dict[str, threading.Event] = {}
_lock = threading.Lock()

class _Cancelled(Exception):
    pass

def cancel_flag(thread_id):
    with _lock:
        return _cancel.setdefault(thread_id, threading.Event())

def cancel_thread(thread_id):
    cancel_flag(thread_id).set()

def clear_cancel(thread_id):
    with _lock:
        _cancel.pop(thread_id, None)

def build_deps(thread_id, profile=None):
    active = get_active_project()
    pid = active.get("project_id")
    deps = AgentDeps(pid, {}, thread_id, active.get("project_path"),
                     profile_id=profile.get("id") if profile else None)
    _set_thread_project_id(thread_id, pid)
    return deps

def _set_thread_project_id(thread_id, project_id):
    if project_id:
        t = thread_store.get(thread_id)
        if t:
            thread_store.set_project_id(thread_id, project_id)

def remember(thread, profile, result):
    thread["_profile"] = profile
    thread_store.set_model_messages(thread["thread_id"], result.all_messages())

def store_embedding(thread_id, project_id, content, profile):
    if not project_id or not content.strip():
        return
    try:
        from database.connection import get_db
        from .embeddings import get_embedding, init_table, store_turn
        conn = get_db.get_connection()
        init_table(conn)
        emb = get_embedding(content, profile)
        if emb:
            store_turn(conn, thread_id, project_id, content, emb)
    except Exception as exc:
        logger.debug("embedding store skipped: %s", exc)

def finish_thread(ts, thread_id, kind, payload=None):
    ts.set_approval_id(thread_id, None)
    if payload:
        ts.event(thread_id, kind, payload)
    ts.set_done(thread_id)
    ts.event(thread_id, "done", {})

async def push_event(ts, as_, cf, thread_id, kind, payload):
    if cf(thread_id).is_set():
        raise _Cancelled()
    ts.event(thread_id, kind, payload)
    if kind == "approval_required" and payload.get("approval_id"):
        as_.add(payload["approval_id"], thread_id)
    if kind == "assistant" and payload.get("content"):
        ts.append_message(thread_id, {"role": "assistant", "content": payload["content"]})
        if not (ts.get(thread_id) or {}).get("title"):
            ts.set_title(thread_id, payload["content"][:60].replace("\n", " "))

def store_assistant_embedding(thread_id, project_id, result, profile):
    t = getattr(result, "output", None)
    if isinstance(t, str) and t.strip():
        store_embedding(thread_id, project_id, t.strip(), profile)
