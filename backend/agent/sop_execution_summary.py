from __future__ import annotations

from typing import Any, Sequence


def execution_summary(messages: Sequence[Any]) -> str | None:
    return execution_summary_from_payload(_last_execute(messages))


def execution_summary_from_payload(payload: Any) -> str | None:
    payload = _unwrap(payload)
    if not isinstance(payload, dict):
        return None
    if payload.get("status") == "blocked":
        return _blocked(payload)
    persisted = payload.get("persisted_outputs") or []
    well_count = _well_count(payload)
    return "\n".join([
        f"I executed the SOP. Status: `{payload.get('status', 'unknown')}`",
        f"Completed scopes: {len(payload.get('results') or [])}",
        f"Affected wells: {well_count}" if well_count else "Affected wells: none reported",
        f"Persisted curves: {_persisted(persisted) if persisted else 'none'}",
        f"Visual outputs: {_visuals(payload.get('visual_outputs') or [])}",
    ])


def _last_execute(messages: Sequence[Any]) -> dict | None:
    found = None
    for msg in messages:
        for part in getattr(msg, "parts", []):
            if getattr(part, "part_kind", "") == "tool-return" and getattr(part, "tool_name", "") == "execute_sop_plan":
                found = getattr(part, "content", None)
    return found if isinstance(found, dict) else None


def _unwrap(payload: Any) -> Any:
    if not isinstance(payload, dict):
        return payload
    nested = payload.get("execute_sop_plan") or payload.get("result")
    return nested if isinstance(nested, dict) else payload


def _blocked(payload: dict) -> str:
    preview = payload.get("preview") or {}
    blockers = preview.get("blockers") or []
    return "\n".join([
        "I tried to execute the SOP, but execution was blocked and no curves were written.",
        f"Status: `{payload.get('status', 'unknown')}`",
        f"Blockers: {'; '.join(str(item) for item in blockers) if blockers else 'none reported'}",
    ])


def _well_count(payload: dict) -> int:
    ids = set()
    for row in payload.get("persisted_outputs") or []:
        if isinstance(row, dict) and row.get("well_id"):
            ids.add(row["well_id"])
    for row in payload.get("results") or []:
        if not isinstance(row, dict):
            continue
        scope = row.get("scope_key")
        if isinstance(scope, str) and ":" in scope:
            ids.add(scope.split(":", 1)[0])
    return len(ids)


def _persisted(rows: list[dict]) -> str:
    counts: dict[str, int] = {}
    for row in rows:
        name = row.get("curve_name") or row.get("name")
        if name:
            counts[name] = counts.get(name, 0) + 1
    return "; ".join(f"{name} ({count})" for name, count in counts.items()) or "none"


def _visuals(rows: list[dict]) -> str:
    if not rows:
        return "none declared"
    return "; ".join(str(row.get("type", "visual")) for row in rows)
