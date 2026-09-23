from unittest.mock import patch, AsyncMock

import pytest

from agent.runtime import _has_tool_history, _route_turn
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
async def test_route_turn_empty_domain_falls_back_to_full_tools():
    with patch("agent.runtime.classify_intent", AsyncMock(return_value="")):
        tools, domain, prompt = await _route_turn("list wells", PROFILE, [], None, None, None)
    assert domain == ""
    assert prompt == ""
    assert tools is None or len(tools) == FULL_TOOL_COUNT


@pytest.mark.asyncio
async def test_classify_intent_api_error_returns_empty():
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
