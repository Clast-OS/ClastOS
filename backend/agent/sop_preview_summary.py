from __future__ import annotations

from typing import Any, Sequence


def preview_summary(messages: Sequence[Any]) -> str | None:
    payload = _last_preview(messages)
    if not isinstance(payload, dict):
        return None
    steps = payload.get("steps") or []
    blockers = payload.get("blockers") or []
    outputs = _outputs(steps)
    visuals = payload.get("visual_outputs") or []
    return "\n".join([
        "I previewed the SOP only; no curves were written.",
        f"Status: `{payload.get('status', 'unknown')}`",
        f"Steps: {_steps(steps)}",
        f"Blockers: {_items(blockers) if blockers else 'none'}",
        f"Expected curves: {_items(outputs) if outputs else 'none'}",
        f"Visual outputs: {_visuals(visuals) if visuals else 'none declared'}",
    ])


def _last_preview(messages: Sequence[Any]) -> dict | None:
    found = None
    for msg in messages:
        for part in getattr(msg, "parts", []):
            if getattr(part, "part_kind", "") == "tool-return" and getattr(part, "tool_name", "") == "preview_sop_plan":
                found = getattr(part, "content", None)
    return found if isinstance(found, dict) else None


def _steps(steps: list[dict]) -> str:
    if not steps:
        return "none"
    rows = []
    for step in steps:
        params = step.get("params") or {}
        suffix = "defaults" if not params else ", ".join(f"{k}={v}" for k, v in params.items())
        rows.append(f"{step.get('name') or step.get('node_id')} ({len(step.get('scopes') or [])} scope(s), {suffix})")
    return "; ".join(rows)


def _outputs(steps: list[dict]) -> list[str]:
    seen, rows = set(), []
    for step in steps:
        for item in step.get("outputs") or []:
            name = item.get("label") or item.get("id")
            if name and name not in seen:
                seen.add(name)
                rows.append(name)
    return rows


def _items(values: list[Any]) -> str:
    return "; ".join(str(value) for value in values)


def _visuals(visuals: list[dict]) -> str:
    rows = []
    for item in visuals:
        kind = item.get("type", "visual")
        detail = item.get("curve") or " vs ".join(v for v in [item.get("x"), item.get("y")] if v)
        rows.append(f"{kind} ({detail})" if detail else kind)
    return "; ".join(rows)
