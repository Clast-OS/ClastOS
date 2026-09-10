import json
from typing import Any, AsyncIterable, Awaitable, Callable

from pydantic_ai.messages import FunctionToolCallEvent, FunctionToolResultEvent
from pydantic_ai.tools import DeferredToolRequests

SsePush = Callable[[str, dict[str, Any]], Awaitable[None]]
ToolResultHook = Callable[[str, Any], None]


def approval_payload(requests: DeferredToolRequests) -> dict[str, Any] | None:
    from .manifest import tool_kind

    part = next(iter(requests.approvals or requests.calls), None)
    if part is None:
        return None
    return {
        "approval_id": part.tool_call_id,
        "name": part.tool_name,
        "arguments": part.args,
        "kind": tool_kind(part.tool_name),
    }


def _result_content(event: FunctionToolResultEvent) -> str:
    value = event.result.content if hasattr(event.result, "content") else event.result.model_response()
    data = value if isinstance(value, (dict, list)) else {"result": value}
    return json.dumps(data, default=str)


def event_stream_handler(push: SsePush, on_tool_result: ToolResultHook | None = None):
    async def _handle(_ctx, event_stream: AsyncIterable[Any]) -> None:
        async for event in event_stream:
            if isinstance(event, FunctionToolCallEvent):
                await push("tool", {
                    "name": event.part.tool_name,
                    "tool_call_id": event.tool_call_id,
                    "content": json.dumps({"args": event.part.args}, default=str),
                    "status": "started",
                })
            if isinstance(event, FunctionToolResultEvent):
                value = event.result.content if hasattr(event.result, "content") else event.result.model_response()
                if on_tool_result:
                    on_tool_result(event.result.tool_name, value)
                await push("tool", {
                    "name": event.result.tool_name,
                    "tool_call_id": event.tool_call_id,
                    "content": _result_content(event),
                    "status": "completed",
                })
                if isinstance(value, dict) and value.get("ui_action"):
                    await push("ui_action", {k: v for k, v in value.items() if k != "ui_action"})

    return _handle
