from typing import Any

from pydantic_ai import Tool
from pydantic_ai.exceptions import ModelRetry

from database.audit import log_action
from database.connection import get_db
from database.connection_project import get_active_project
from database.project_entities import get_current_user
from .context_guard import guard_context


def conn():
    if not get_active_project().get("project_id"):
        raise ModelRetry("No active project is open.")
    return get_db.get_connection()


def active_project() -> dict[str, Any]:
    return get_active_project()


def user(connection) -> tuple[str, str]:
    current = get_current_user(connection) or ("SYSTEM", "SYSTEM")
    return current[0], current[1]


def audit(connection, action: str, obj_type: str, obj_id: str, obj_name: str, description: str, before=None, after=None) -> None:
    uid, username = user(connection)
    log_action(
        connection,
        user_id=uid,
        username=username,
        action_type=action,
        object_type=obj_type,
        object_id=obj_id,
        object_name=obj_name,
        description=description,
        before_value=before,
        after_value=after,
        agent_action=True,
        agent_confidence=1.0,
    )


def name_error(value: str | None, max_len: int = 128) -> str | None:
    text = (value or "").strip()
    if not text:
        return "name is required"
    if len(text) > max_len:
        return f"name too long (max {max_len} chars)"
    return None


def tool(function, *, kind: str = "read", requires_approval: bool = False, required_context=(), **kwargs) -> Tool:
    wrapped = guard_context(function, required_context)
    meta = {"kind": kind}
    if required_context:
        meta["required_context"] = [label for label, _ in required_context]
    return Tool(wrapped, requires_approval=requires_approval, metadata=meta, **kwargs)
