from __future__ import annotations

from typing import Any


def approval_text(payload: dict[str, Any]) -> str:
    name = str(payload.get("name") or "the requested action")
    if name == "execute_sop_plan":
        return ("I found the SOP execution path and it is ready to run, but it needs "
                "approval before writing curves to the project. Approve the operator "
                "action to persist the outputs.")
    return f"{_label(name)} is ready, but it needs approval before I make changes."


def _label(name: str) -> str:
    return name.replace("_", " ").strip().capitalize()
