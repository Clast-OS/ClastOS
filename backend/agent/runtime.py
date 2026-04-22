from typing import Any, Sequence

from pydantic_ai import Agent
from pydantic_ai.messages import ModelMessage, ModelMessagesTypeAdapter
from pydantic_ai.tools import DeferredToolRequests, DeferredToolResults

from .deps import AgentDeps
from .model_factory import build_model
from .streaming import approval_payload, event_stream_handler
from .system_prompt import SYSTEM_PROMPT


def build_agent(profile: dict[str, Any], *, tools: Sequence[Any] = (), model: Any = None) -> Agent[AgentDeps, Any]:
    return Agent(
        model or build_model(profile),
        deps_type=AgentDeps,
        system_prompt=SYSTEM_PROMPT,
        output_type=[str, DeferredToolRequests],
        retries=2,
        tools=tools,
        defer_model_check=True,
    )


def load_messages(raw: bytes | str | None) -> list[ModelMessage]:
    if not raw:
        return []
    return ModelMessagesTypeAdapter.validate_json(raw.encode() if isinstance(raw, str) else raw)


async def run_turn(
    profile: dict[str, Any], message: str | None, deps: AgentDeps, push, *, tools: Sequence[Any] = (),
    history: Sequence[ModelMessage] | None = None, deferred: DeferredToolResults | None = None, model: Any = None,
):
    result = await build_agent(profile, tools=tools, model=model).run(
        message, deps=deps, message_history=history, deferred_tool_results=deferred,
        event_stream_handler=event_stream_handler(push),
    )
    if isinstance(result.output, DeferredToolRequests):
        payload = approval_payload(result.output)
        if payload:
            await push("approval_required", payload)
        return result
    if result.output:
        await push("assistant", {"content": result.output, "tool_calls": []})
    await push("done", {})
    return result
