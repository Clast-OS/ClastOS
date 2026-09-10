"""Tests for apply_sliding_window with real ModelMessage types."""
import uuid

from pydantic_ai.messages import (
    ModelMessage, ModelMessagesTypeAdapter, ModelRequest, ModelResponse,
    SystemPromptPart, TextPart, ToolCallPart, ToolReturnPart, UserPromptPart,
)
from agent.memory import MAX_TURNS, apply_sliding_window


def _req(text: str, *parts) -> ModelRequest:
    return ModelRequest(parts=[UserPromptPart(content=text)] + list(parts))


def _resp(text: str) -> ModelResponse:
    return ModelResponse(parts=[TextPart(content=text)])


def _history(n: int) -> list[ModelMessage]:
    msgs: list[ModelMessage] = []
    for i in range(n):
        msgs.append(_req(f"message {i}"))
        msgs.append(_resp(f"response {i}"))
    return msgs


def test_under_limit_unchanged():
    msgs = _history(5)
    result = apply_sliding_window(msgs)
    assert len(result) == len(msgs)
    assert result == msgs


def test_at_limit_unchanged():
    msgs = _history(MAX_TURNS // 2)
    result = apply_sliding_window(msgs)
    assert result == msgs


def test_over_limit_prepends_summary():
    n = (MAX_TURNS // 2) + 10
    msgs = _history(n)
    result = apply_sliding_window(msgs)
    assert len(result) == MAX_TURNS + 1
    assert isinstance(result[0], ModelRequest)
    parts = result[0].parts
    assert len(parts) == 1
    assert isinstance(parts[0], SystemPromptPart)
    assert "Earlier conversation summary" in parts[0].content
    assert "user:" in parts[0].content
    assert "assistant:" in parts[0].content
    assert result[1:] == msgs[-MAX_TURNS:]


def test_empty_returns_empty():
    assert apply_sliding_window(None) == []
    assert apply_sliding_window([]) == []


def test_validates_through_adapter():
    msgs = _history((MAX_TURNS // 2) + 10)
    result = apply_sliding_window(msgs)
    serialized = ModelMessagesTypeAdapter.dump_json(list(result))
    restored = ModelMessagesTypeAdapter.validate_json(serialized)
    assert len(restored) == len(result)
    assert isinstance(restored[0], ModelRequest)
    parts = restored[0].parts
    assert isinstance(parts[0], SystemPromptPart)
