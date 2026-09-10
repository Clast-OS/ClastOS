import asyncio

import pytest
from pydantic_ai import Tool
from pydantic_ai.models.test import TestModel

from agent.deps import AgentDeps
from agent.proactive import build_checkpoint, suggest_next
from agent.runtime import run_turn


def test_build_checkpoint_empty_returns_none():
    assert build_checkpoint([]) is None


def test_build_checkpoint_single_tool_returns_none():
    assert build_checkpoint([("list_wells", {"status": "ok"})]) is None


def test_build_checkpoint_two_tools_returns_checkpoint():
    result = build_checkpoint([("list_wells", {"status": "ok"}), ("list_curves", {"status": "ok"})])
    assert result is not None
    assert result["count"] == 2
    assert result["tools"][0] == {"tool": "list_wells", "status": "ok"}
    assert result["tools"][1] == {"tool": "list_curves", "status": "ok"}


def test_suggest_next_unknown_tool_returns_none():
    assert suggest_next([("bogus", {})]) is None


def test_suggest_next_known_tool_returns_suggestion():
    result = suggest_next([("list_wells", {"status": "ok"})])
    assert result is not None
    assert "specific well" in result


def test_suggest_next_blocked_suppressed():
    result = suggest_next([("preview_sop_plan", {"status": "blocked"})])
    assert result is None


def test_suggest_next_error_suppressed():
    result = suggest_next([("calculate_vshale", {"status": "error"})])
    assert result is None


def test_suggest_next_rejected_suppressed():
    result = suggest_next([("execute_sop_plan", {"status": "rejected"})])
    assert result is None


@pytest.mark.asyncio
async def test_multi_tool_emits_checkpoint_event():
    events = []

    async def push(kind, payload):
        events.append((kind, payload))

    async def ping(_ctx, value="x"):
        return "pong"

    async def pong(_ctx, value="y"):
        return "ping"

    deps = AgentDeps(project_id=None, user={}, thread_id="t-check", active_project_path=None)
    profile = {"provider_kind": "openrouter", "model": "demo", "api_key": "secret"}
    await run_turn(profile, "hello", deps, push, tools=[Tool(ping), Tool(pong)], model=TestModel(call_tools=["ping", "pong"]))
    kinds = [k for k, _ in events]
    assert kinds == ["tool", "tool", "tool", "tool", "assistant", "checkpoint", "done"], kinds
    cp = next(p for k, p in events if k == "checkpoint")
    assert cp["count"] == 2
