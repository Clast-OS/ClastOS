import logging
import time as _time
from typing import Any
from pydantic_ai.tools import DeferredToolRequests
from .agent_builder import approval_results, build_agent
from .approval_text import approval_text
from .context_prompt import build_ui_context
from .deps import AgentDeps
from .memory import apply_sliding_window
from .prompt_rules import BASE_PROMPT, DOMAIN_INSTRUCTIONS
from .router import classify_intent
from .tools import get_tools_for_domain
from .sop_execution_summary import execution_summary, execution_summary_from_payload
from .sop_preview_summary import preview_summary
from .streaming import approval_payload, event_stream_handler
from .system_prompt import build_project_context
from .tool_summaries import summarize_tool_result
from .proactive import build_checkpoint, suggest_next
from .validation import validate_tool_result
from services.agent_context import agent_context_service

logger = logging.getLogger(__name__)

def _has_tool_history(history):
    return any(getattr(p, "part_kind", "") in ("tool-call", "tool-return") for m in (history or []) for p in getattr(m, "parts", []))


async def _route_turn(message, profile, history, tools, deferred, model):
    if tools is not None or deferred is not None or model is not None or _has_tool_history(history):
        return None if tools is None else tools, "", ""
    domain = await classify_intent(message or "", profile, history[-4:] if history else None)
    return get_tools_for_domain(domain), domain, DOMAIN_INSTRUCTIONS.get(domain, "")

async def run_turn(profile, message, deps, push, *, tools=None, history=None, deferred=None, model=None):
    start = _time.time()
    turn_id = f"turn_{deps.thread_id[:8]}_{int(start * 1000) % 10000}"
    logger.info("[%s] start | model=%s | message=%s", turn_id, profile.get("model", "?"), (message or "")[:80])
    history = apply_sliding_window(history)
    tools, domain, domain_prompt = await _route_turn(message, profile, history, tools, deferred, model)
    if domain: logger.info("[%s] routed domain=%s tools=%d", turn_id, domain, len(tools) if isinstance(tools, list) else 0)
    context = build_project_context(deps, profile=profile, query_text=message)
    snapshot = agent_context_service.get_for_project(deps.project_id)
    ui_context = build_ui_context(snapshot) if snapshot else None
    if ui_context:
        context = f"{context}\n{ui_context}".strip() if context else ui_context
    system_prompt = f"{BASE_PROMPT}\n{domain_prompt}\n{context}".strip()
    tool_results: list[tuple[str, Any]] = []
    def record(name, value): tool_results.append((name, value)); logger.info("[%s] tool=%s | status=%s", turn_id, name, _tool_status(value))
    result = await build_agent(profile, system_prompt=system_prompt, tools=tools, model=model).run(
        message, deps=deps, message_history=history, deferred_tool_results=deferred,
        event_stream_handler=event_stream_handler(push, record),
    )
    elapsed = _time.time() - start
    if isinstance(result.output, DeferredToolRequests):
        logger.info("[%s] approval_required | elapsed=%.2fs", turn_id, elapsed)
        payload = approval_payload(result.output)
        if payload:
            await push("approval_required", payload)
            await push("assistant", {"content": approval_text(payload), "tool_calls": []})
        return result
    parts = [p for m in result.all_messages() for p in getattr(m, "parts", [])]
    tool_ran = any(getattr(p, "part_kind", "") in ("tool-call", "tool-return") for p in parts)
    tool_names = [getattr(p, "tool_name", "?") for p in parts if getattr(p, "part_kind", "") == "tool-call"]
    sop_payload = next((v for n, v in reversed(tool_results) if n == "execute_sop_plan"), None)
    summary = next((summarize_tool_result(n, v) for n, v in reversed(tool_results)), None)
    text = (execution_summary(result.all_messages()) or execution_summary_from_payload(sop_payload) or preview_summary(result.all_messages()) or summary or result.output or ("✓ Done." if tool_ran else ""))
    for name, value in tool_results:
        if v := validate_tool_result(name, value): await push("validation", v)
    logger.info("[%s] done | elapsed=%.2fs | tools=%s | output_len=%d", turn_id, elapsed, tool_names, len(text or ""))
    sg = suggest_next(tool_results)
    if sg: text = f"{text}\n\n{sg}" if text else sg
    if text: await push("assistant", {"content": text, "tool_calls": []})
    cp = build_checkpoint(tool_results)
    if cp: await push("checkpoint", cp)
    await push("done", {})
    return result


async def resume_turn(profile, deps, push, *, approval_id, approved, history=None, tools=None, model=None):
    return await run_turn(profile, "Continue after the tool approval decision.", deps, push, tools=tools,
                          history=history, deferred=approval_results(approval_id, approved), model=model)


def _tool_status(value):
    return (value.get("status", "?") if isinstance(value, dict)
            else str(value.status) if hasattr(value, "status") else "ok")
