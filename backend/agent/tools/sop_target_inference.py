from __future__ import annotations

import re

from agent.runtime_store import thread_store


def infer_sop_targets(conn, thread_id: str) -> list[str] | None:
    message = _last_user_message(thread_id)
    if not message:
        return None
    names = _mentioned_wells(conn, message)
    return names or None


def _last_user_message(thread_id: str) -> str:
    for message in reversed(thread_store.get_messages(thread_id)):
        if message.get("role") == "user":
            return str(message.get("content") or "")
    return ""


def _mentioned_wells(conn, text: str) -> list[str]:
    rows = conn.execute(
        "SELECT well_name FROM wells WHERE is_active = TRUE ORDER BY LENGTH(well_name) DESC"
    ).fetchall()
    names = []
    for row in rows:
        name = str(row[0])
        if _has_target_phrase(text, name):
            names.append(name)
    return names


def _has_target_phrase(text: str, name: str) -> bool:
    escaped = re.escape(name)
    boundary = r"(?![A-Za-z0-9_.:/-])"
    patterns = [
        rf"\bfor\s+wells?\s+{escaped}{boundary}",
        rf"\bon\s+wells?\s+{escaped}{boundary}",
        rf"\bin\s+wells?\s+{escaped}{boundary}",
    ]
    return any(re.search(pattern, text, re.IGNORECASE) for pattern in patterns)
