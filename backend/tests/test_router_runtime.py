from types import SimpleNamespace
from unittest.mock import patch, AsyncMock

import pytest

from agent.runtime import _crossplot_open_args, _handle_direct_crossplot_open, _has_tool_history, _route_turn
from agent.router import classify_intent
from agent.tools import get_tools

FULL_TOOL_COUNT = len(get_tools())
PROFILE = {"provider_kind": "openai", "model": "gpt-4o-mini", "api_key": "sk-test"}

def test_has_tool_history_empty():
    assert _has_tool_history(None) is False
    assert _has_tool_history([]) is False


def test_has_tool_history_no_tools():
    from pydantic_ai.messages import ModelRequest, UserPromptPart
    msg = ModelRequest(parts=[UserPromptPart(content="hello", timestamp="now")])
    assert _has_tool_history([msg]) is False


def test_has_tool_history_with_tool_call():
    from pydantic_ai.messages import ModelRequest, ToolCallPart
    msg = ModelRequest(parts=[ToolCallPart(tool_name="list_wells", args="{}", tool_call_id="1")])
    assert _has_tool_history([msg]) is True


def test_has_tool_history_with_tool_return():
    from pydantic_ai.messages import ModelRequest, ToolReturnPart
    msg = ModelRequest(parts=[ToolReturnPart(tool_name="list_wells", content="{}", timestamp="now")])
    assert _has_tool_history([msg]) is True


@pytest.mark.asyncio
async def test_route_turn_valid_domain_narrows_tools():
    with patch("agent.runtime.classify_intent", AsyncMock(return_value="data")):
        tools, domain, prompt = await _route_turn("list wells", PROFILE, [], None, None, None)
    assert domain == "data"
    assert prompt
    # Domain routing narrows the full toolset and keeps the data-domain import tools.
    assert tools is not None and len(tools) < FULL_TOOL_COUNT
    names = {tool.name for tool in tools}
    assert {"list_wells", "analyze_las", "commit_log", "load_files_from_folder"} <= names


@pytest.mark.asyncio
async def test_direct_folder_load_uses_panel_directory_without_asking():
    from agent.context_models import UIStateSnapshot
    from agent.deps import AgentDeps
    from agent.runtime import _handle_direct_folder_load

    snapshot = UIStateSnapshot(
        snapshot_id="snap-folder",
        created_at="2026-05-18T00:00:00Z",
        source="send_atomic",
        project_context={"data_directory": "/data/logs"},
    )
    deps = AgentDeps("project-1", {}, "thread-1", "/project")
    events: list[tuple[str, dict]] = []

    async def push(kind: str, payload: dict) -> None:
        events.append((kind, payload))

    tool = AsyncMock(return_value={
        "status": "complete",
        "folder_path": "/data/logs",
        "summary": "Loaded all 1 file(s) from /data/logs.",
    })
    with patch("agent.runtime.load_files_from_folder", tool):
        handled = await _handle_direct_folder_load("load las file in folder", deps, push, snapshot, "turn-1")

    assert handled is True
    assert tool.await_args.args[1].folder_path is None
    assert tool.await_args.args[1].dry_run is False
    assert events[0][0] == "tool"
    assert events[-1] == ("done", {})


@pytest.mark.asyncio
async def test_route_turn_empty_domain_falls_back_to_full_tools():
    with patch("agent.runtime.classify_intent", AsyncMock(return_value="")):
        tools, domain, prompt = await _route_turn("list wells", PROFILE, [], None, None, None)
    assert domain == ""
    assert prompt == ""
    assert tools is None or len(tools) == FULL_TOOL_COUNT


@pytest.mark.asyncio
async def test_classify_intent_api_error_returns_empty(monkeypatch, tmp_path):
    # Isolate the user cache: auto-enable must not fire from real weights here.
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.delenv("CLASTOS_JULIA_ENABLED", raising=False)
    monkeypatch.delenv("JULIA_MODEL_PATH", raising=False)
    with patch("agent.router.build_model", side_effect=RuntimeError("API down")):
        result = await classify_intent("hello", PROFILE)
    assert result == ""

@pytest.mark.asyncio
async def test_route_turn_skip_explicit_tools():
    tools, domain, prompt = await _route_turn("hello", PROFILE, [], ["some_tool"], None, None)
    assert tools is not None and isinstance(tools, list) and len(tools) == 1

@pytest.mark.asyncio
async def test_route_turn_skip_explicit_model():
    tools, domain, prompt = await _route_turn("hello", PROFILE, [], None, None, object())
    assert domain == "" and prompt == ""


@pytest.mark.asyncio
async def test_route_turn_skip_deferred():
    tools, domain, prompt = await _route_turn("hello", PROFILE, [], None, "deferred_val", None)
    assert domain == "" and prompt == ""


@pytest.mark.asyncio
async def test_route_turn_skip_tool_history():
    from pydantic_ai.messages import ModelRequest, ToolCallPart
    msg = ModelRequest(parts=[ToolCallPart(tool_name="list_wells", args="{}", tool_call_id="1")])
    tools, domain, prompt = await _route_turn("hello", PROFILE, [msg], None, None, None)
    assert domain == "" and prompt == ""


def test_crossplot_open_args_parses_vs_pair_and_well():
    args = _crossplot_open_args("add a NPHI vs RHOB crossplot for well L05-07", None)
    assert args == {"x_term": "NPHI", "y_term": "RHOB", "well_ids": ["L05-07"]}


def test_crossplot_open_args_skips_without_well_or_pair():
    assert _crossplot_open_args("open a crossplot", None) is None
    assert _crossplot_open_args("add L05-06 to the crossplot", None) is None


def test_crossplot_open_args_skips_active_plot_follow_up():
    snapshot = SimpleNamespace(crossplot_context=SimpleNamespace(chart_id="c1"))
    assert _crossplot_open_args("add L05-06 to the same crossplot", snapshot) is None


@pytest.mark.asyncio
async def test_direct_crossplot_open_bypasses_llm():
    from agent.deps import AgentDeps

    deps = AgentDeps("project-1", {}, "thread-1", "/project")
    events: list[tuple[str, dict]] = []

    async def push(kind: str, payload: dict) -> None:
        events.append((kind, payload))

    tool = AsyncMock(return_value={
        "status": "complete",
        "ui_action": {"action": "open_crossplot"},
        "summary": "Prepared RHOB vs NPHI for 1 well.",
    })
    with patch("agent.runtime.open_crossplot", tool):
        handled = await _handle_direct_crossplot_open(
            "add a NPHI vs RHOB crossplot for well L05-07", deps, push, None, "turn-1")

    assert handled is True
    assert tool.await_args.args[1].x_term == "NPHI"
    assert tool.await_args.args[1].y_term == "RHOB"
    assert list(tool.await_args.args[1].well_ids) == ["L05-07"]
    kinds = [kind for kind, _ in events]
    assert kinds[0] == "tool" and "ui_action" in kinds
    assert events[-1] == ("done", {})
