from typing import Any, Sequence

from pydantic_ai import Agent
from pydantic_ai.messages import ModelMessage, ModelMessagesTypeAdapter
from pydantic_ai.tools import DeferredToolRequests, DeferredToolResults

from .approval_text import approval_text
from .deps import AgentDeps
from .model_factory import build_model
from .sop_execution_summary import execution_summary, execution_summary_from_payload
from .sop_preview_summary import preview_summary
from .streaming import approval_payload, event_stream_handler
from .system_prompt import SYSTEM_PROMPT
from .tool_summaries import summarize_tool_result
from .tools import get_tools


def build_agent(profile: dict[str, Any], *, tools: Sequence[Any] | None = None, model: Any = None) -> Agent[AgentDeps, Any]:
    return Agent(
        model or build_model(profile),
        deps_type=AgentDeps,
        system_prompt=SYSTEM_PROMPT,
        output_type=[str, DeferredToolRequests],
        retries=2,
        tools=list(tools) if tools is not None else get_tools(),
        defer_model_check=True,
    )


def load_messages(raw: bytes | str | None) -> list[ModelMessage]:
    if not raw:
        return []
    return ModelMessagesTypeAdapter.validate_json(raw.encode() if isinstance(raw, str) else raw)

def approval_results(approval_id: str, approved: bool) -> DeferredToolResults:
    return DeferredToolResults(approvals={approval_id: approved})

async def run_turn(
    profile: dict[str, Any], message: str | None, deps: AgentDeps, push, *, tools: Sequence[Any] | None = None,
    history: Sequence[ModelMessage] | None = None, deferred: DeferredToolResults | None = None, model: Any = None,
):
    tool_results: list[tuple[str, Any]] = []
    def record_tool_result(name: str, value: Any) -> None: tool_results.append((name, value))

    result = await build_agent(profile, tools=tools, model=model).run(
        message, deps=deps, message_history=history, deferred_tool_results=deferred,
        event_stream_handler=event_stream_handler(push, record_tool_result),
    )
    if isinstance(result.output, DeferredToolRequests):
        payload = approval_payload(result.output)
        if payload:
            await push("approval_required", payload)
            await push("assistant", {"content": approval_text(payload), "tool_calls": []})
        return result

    parts = [p for m in result.all_messages() for p in getattr(m, "parts", [])]
    tool_ran = any(getattr(p, "part_kind", "") in ("tool-call", "tool-return") for p in parts)
    sop_payload = next((v for n, v in reversed(tool_results) if n == "execute_sop_plan"), None)
    summary = next((summarize_tool_result(n, v) for n, v in reversed(tool_results)), None)
    text = (
        execution_summary(result.all_messages())
        or execution_summary_from_payload(sop_payload)
        or preview_summary(result.all_messages())
        or summary
        or result.output
        or ("✓ Done." if tool_ran else "")
    )
    if text:
        await push("assistant", {"content": text, "tool_calls": []})
    await push("done", {})
    return result

async def resume_turn(
    profile: dict[str, Any], deps: AgentDeps, push, *, approval_id: str, approved: bool,
    history: Sequence[ModelMessage], tools: Sequence[Any] | None = None, model: Any = None,
):
    return await run_turn(profile, "Continue after the tool approval decision.", deps, push, tools=tools,
                          history=history, deferred=approval_results(approval_id, approved), model=model)
