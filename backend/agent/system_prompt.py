import logging

from agent.deps import AgentDeps
from agent.prompt_rules import BASE_PROMPT
from agent.user_node_context import list_user_node_caps

SYSTEM_PROMPT = BASE_PROMPT

logger = logging.getLogger(__name__)


def build_project_context(deps: AgentDeps, profile: dict | None = None, query_text: str | None = None) -> str:
    parts = []
    if deps.active_project_path:
        parts.append(f"Active project: {deps.active_project_path}")
    if deps.project_id:
        try:
            from database.connection import get_db
            conn = get_db.get_connection()
            well_count = conn.execute("SELECT COUNT(*) FROM wells WHERE is_active = TRUE").fetchone()[0]
            curve_count = conn.execute("SELECT COUNT(*) FROM curves WHERE is_active = TRUE").fetchone()[0]
            parts.append(f"Project has {well_count} well(s), {curve_count} curve(s).")
            caps = list_user_node_caps()
            if caps:
                nd = [f"  {c['name']}  inputs=[{(', '.join(c['inputs']) if c['inputs'] else 'none')}]  params=[{(', '.join(f'{p[1]} ({p[0]})' for p in c['params']) if c['params'] else 'none')}]" for c in caps]
                parts.append(f"User nodes ({len(caps)}):\n" + "\n".join(nd))
            else:
                parts.append("User nodes (0): none")
        except Exception as exc:
            logger.warning("build_project_context failed: %s", exc)
    if deps.current_well_id:
        parts.append(f"Currently active well: {deps.current_well_id}")
    if deps.current_canvas_id:
        parts.append(f"Currently active canvas: {deps.current_canvas_id}")
    try:
        ctx = _other_threads(deps)
        if ctx:
            parts.append(ctx)
    except Exception:
        logger.debug("cross-thread recall skipped", exc_info=True)
    try:
        if query_text and deps.project_id and profile:
            from database.connection import get_db
            from .embeddings import recall as semantic_recall
            semantic = semantic_recall(get_db.get_connection(), query_text, deps.project_id, profile, limit=2)
            if semantic:
                lines = ["Related past context:"]
                for item in semantic:
                    lines.append(f"  [{item['score']}] {item['content']}")
                parts.append("\n".join(lines))
    except Exception:
        logger.debug("semantic recall skipped", exc_info=True)
    return "\n".join(parts)


def _other_threads(deps: AgentDeps) -> str | None:
    if not deps.project_id:
        return None
    from .runtime_store import thread_store
    threads = thread_store.list_threads(limit=50)
    matches = [
        t for t in threads
        if t["thread_id"] != deps.thread_id
        and t.get("project_id") == deps.project_id
        and (not deps.profile_id or t.get("profile_id") == deps.profile_id)
    ]
    if not matches:
        return None
    matches.sort(key=lambda t: t.get("created_at", 0), reverse=True)
    lines = ["Other conversations in this project:"]
    for t in matches[:3]:
        title = (t.get("title") or "untitled")[:60]
        lines.append(f"  - {title}")
    return "\n".join(lines)


def build_system_prompt(deps: AgentDeps) -> str:
    context = build_project_context(deps)
    return f"{BASE_PROMPT}\n{context}" if context else BASE_PROMPT
