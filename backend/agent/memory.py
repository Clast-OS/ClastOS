from __future__ import annotations

from typing import Sequence

from pydantic_ai.messages import ModelMessage, ModelRequest, SystemPromptPart

MAX_TURNS = 20


def apply_sliding_window(
    history: Sequence[ModelMessage] | None,
) -> Sequence[ModelMessage]:
    if not history:
        return []
    if len(history) <= MAX_TURNS:
        return history
    keep = list(history[-MAX_TURNS:])
    trimmed = list(history[:-MAX_TURNS])
    summary = _summarize(trimmed)
    if summary:
        keep.insert(0, ModelRequest(parts=[SystemPromptPart(content=summary)]))
    return keep


def _summarize(messages: list[ModelMessage]) -> str | None:
    counts: dict[str, int] = {}
    for msg in messages:
        for part in getattr(msg, "parts", []):
            kind = getattr(part, "part_kind", "")
            if kind == "user-prompt":
                counts["user"] = counts.get("user", 0) + 1
            elif kind in ("tool-call", "tool-return"):
                counts["tool"] = counts.get("tool", 0) + 1
            elif kind == "system-prompt":
                continue
            else:
                counts["assistant"] = counts.get("assistant", 0) + 1
    if not counts:
        return None
    total = sum(counts.values())
    detail = ", ".join(f"{k}: {v}" for k, v in sorted(counts.items()))
    return f"[Earlier conversation summary: {total} messages — {detail}]"


def other_threads_context(
    project_id: str | None,
    profile_id: str | None,
    current_thread_id: str,
    limit: int = 3,
) -> str | None:
    if not project_id:
        return None
    from .runtime_store import thread_store
    threads = thread_store.list_threads(limit=50)
    matches = [
        t for t in threads
        if t["thread_id"] != current_thread_id
        and t.get("project_id") == project_id
        and (not profile_id or t.get("profile_id") == profile_id)
    ]
    if not matches:
        return None
    matches.sort(key=lambda t: t.get("created_at", 0), reverse=True)
    lines = ["Other conversations in this project:"]
    for t in matches[:limit]:
        title = (t.get("title") or "untitled")[:60]
        lines.append(f"  - {title}")
    return "\n".join(lines)
