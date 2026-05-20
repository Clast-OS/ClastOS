from collections.abc import Sequence
from functools import wraps
from typing import Any

from pydantic_ai.exceptions import ModelRetry

from services.agent_context import agent_context_service

ContextRule = tuple[str, tuple[str, ...]]


def require(label: str, *sources: str) -> ContextRule:
    return label, tuple(sources)


def guard_context(function, rules: Sequence[ContextRule]):
    if not rules:
        return function

    @wraps(function)
    async def wrapped(*args, **kwargs):
        ctx = args[0] if args else kwargs.get("ctx")
        params = args[1] if len(args) > 1 else kwargs.get("params")
        deps = getattr(ctx, "deps", None)
        snapshot = agent_context_service.get_for_project(getattr(deps, "project_id", None))
        missing: list[str] = []
        for label, sources in rules:
            value = next((_read_source(params, deps, snapshot, item) for item in sources if _present(_read_source(params, deps, snapshot, item))), None)
            if not _present(value):
                missing.append(label)
                continue
            _fill_param(params, sources, value)
        if missing:
            labels = ", ".join(missing)
            raise ModelRetry(f"Missing required context: {labels}. Select it in ClastOS or provide it explicitly.")
        return await function(*args, **kwargs)

    return wrapped


def _read_source(params, deps, snapshot, source: str):
    kind, _, path = source.partition(":")
    target = {"param": params, "deps": deps, "ctx": snapshot}.get(kind)
    return _dig(target, path)


def _fill_param(params, sources: tuple[str, ...], value: Any) -> None:
    for source in sources:
        if not source.startswith("param:"):
            continue
        field = source.split(":", 1)[1]
        if _present(_dig(params, field)):
            return
        if hasattr(params, field):
            setattr(params, field, value)
        return


def _dig(target, path: str):
    value = target
    for part in path.split("."):
        value = getattr(value, part, None) if value is not None else None
    return value


def _present(value: Any) -> bool:
    if value is None:
        return False
    if isinstance(value, str):
        return bool(value.strip())
    if isinstance(value, (list, dict, tuple, set)):
        return bool(value)
    return True
