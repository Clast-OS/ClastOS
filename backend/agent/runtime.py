import asyncio
import logging
import json
import re
import time as _time
from typing import Any
from pydantic_ai import RunContext
from pydantic_ai.tools import DeferredToolRequests
from .agent_builder import approval_results, build_agent
from .approval_text import approval_text
from .context_prompt import build_ui_context
from .deps import AgentDeps
from .memory import apply_sliding_window
from .model_factory import model_settings
from .prompt_rules import BASE_PROMPT, DOMAIN_INSTRUCTIONS
from .router import classify_intent, get_last_gate
from .tools import get_tools_for_domain
from .sop_execution_summary import execution_summary, execution_summary_from_payload
from .sop_preview_summary import preview_summary
from .streaming import approval_payload, event_stream_handler
from .system_prompt import build_intent_context, build_project_context
from .tools.crossplot_schemas import CrossplotDatasetInput, CrossplotEndpointInput, CrossplotOpenInput
from .tools.crossplot_ui_tools import open_crossplot, set_crossplot_datasets, set_crossplot_endpoint
from .tools.histogram import open_histogram, set_histogram_datasets
from .tools.histogram_schemas import HistogramDatasetInput, HistogramOpenInput
from .tool_summaries import summarize_tool_result
from .tools.import_las import load_files_from_folder
from .tools.schemas import FolderLoadInput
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
    gate = get_last_gate()
    if gate:
        logger.info("gate source=%s mode=%s domain=%s domain_p=%.2f needs_llm_p=%.2f gate_ms=%.1f",
                    gate.get("source"), gate.get("mode"), gate.get("domain"),
                    float(gate.get("domain_prob", 0.0) or 0.0),
                    float(gate.get("needs_llm_prob", 1.0) if gate.get("needs_llm_prob") is not None else 1.0),
                    float(gate.get("predict_ms", 0.0) or 0.0))
    return get_tools_for_domain(domain), domain, DOMAIN_INSTRUCTIONS.get(domain, "")
def _build_turn_context(deps, profile, message, snapshot) -> str:
    """Assemble the system-prompt context (sync; runs in a worker thread).

    Pure assembly: project counts, user-node caps, UI snapshot, active
    intent. Kept as module-global lookups so existing
    ``patch("agent.runtime.<name>")`` test hooks keep working.
    """
    context = build_project_context(deps, profile=profile, query_text=message)
    ui_context = build_ui_context(snapshot) if snapshot else None
    if ui_context:
        context = f"{context}\n{ui_context}".strip() if context else ui_context
    intent_context = build_intent_context()
    if intent_context:
        context = f"{context}\n{intent_context}".strip() if context else intent_context
    return context


async def run_turn(profile, message, deps, push, *, tools=None, history=None, deferred=None, model=None):
    start = _time.time()
    turn_id = f"turn_{deps.thread_id[:8]}_{int(start * 1000) % 10000}"
    logger.info("[%s] start | model=%s | message=%s", turn_id, profile.get("model", "?"), (message or "")[:80])
    history = apply_sliding_window(history)
    direct_actions_enabled = tools is None and deferred is None and model is None
    snapshot = agent_context_service.get_for_project(deps.project_id)
    if direct_actions_enabled and await _handle_direct_folder_load(message or "", deps, push, snapshot, turn_id):
        return None
    if direct_actions_enabled and await _handle_direct_histogram_append(message or "", deps, push, snapshot, turn_id):
        return None
    if direct_actions_enabled and await _handle_direct_histogram_open(message or "", deps, push, turn_id):
        return None
    if direct_actions_enabled and await _handle_direct_crossplot_open(message or "", deps, push, snapshot, turn_id):
        return None
    if direct_actions_enabled and await _handle_direct_crossplot_endpoint(message or "", deps, push, snapshot, turn_id):
        return None
    if direct_actions_enabled and await _handle_direct_crossplot_append(message or "", deps, push, snapshot, turn_id):
        return None
    # Route (keyword/Julia/LLM) and assemble prompt context concurrently:
    # neither needs the other's result, and context assembly may hit DuckDB
    # plus semantic recall while the gate runs inference or a router call.
    route_task = asyncio.create_task(
        _route_turn(message, profile, history, tools, deferred, model))
    context_task = asyncio.create_task(
        asyncio.to_thread(_build_turn_context, deps, profile, message, snapshot))
    tools, domain, domain_prompt = await route_task
    if domain: logger.info("[%s] routed domain=%s tools=%d", turn_id, domain, len(tools) if isinstance(tools, list) else 0)
    context = await context_task
    system_prompt = f"{BASE_PROMPT}\n{domain_prompt}\n{context}".strip()
    tool_results: list[tuple[str, Any]] = []
    def record(name, value): tool_results.append((name, value)); logger.info("[%s] tool=%s | status=%s", turn_id, name, _tool_status(value))
    result = await build_agent(profile, system_prompt=system_prompt, tools=tools, model=model).run(
        message, deps=deps, message_history=history, deferred_tool_results=deferred,
        event_stream_handler=event_stream_handler(push, record),
        model_settings=model_settings(profile),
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
    return await run_turn(profile, "Complete the approved tool call and summarize only the tool result.", deps, push, tools=tools, history=history, deferred=approval_results(approval_id, approved), model=model)

def _tool_status(value):
    return value.get("status", "?") if isinstance(value, dict) else str(value.status) if hasattr(value, "status") else "ok"


_WELL_REF_RE = re.compile(r"\bwell\s+([A-Za-z0-9][A-Za-z0-9._/-]*)", re.IGNORECASE)
_APPEND_VERBS = ("add", "include", "also", "same")
_CROSSPLOT_APPEND_CUES = ("same", "crossplot", "this plot", "active plot", "nphi", "rhob", "density", "neutron")
_HISTOGRAM_APPEND_CUES = ("same", "histogram", "this histogram", "active histogram", "include", "add")
_CROSSPLOT_SPECIFIC_CUES = ("crossplot", "cross plot", " vs ", "nphi", "rhob")
_ENDPOINT_VALUE_RE = re.compile(
    r"\b([A-Za-z][A-Za-z0-9_/-]*)\s+([A-Za-z][A-Za-z0-9_/-]*)\s+endpoint\b.*?\b(?:to|=)\s*(-?\d+(?:\.\d+)?)",
    re.IGNORECASE,
)
_HISTOGRAM_CURVE_STOPWORDS = {
    "a", "an", "the", "of", "for", "from", "fro", "well", "wells", "current",
    "active", "new", "histogram", "plot", "chart", "please",
}


def _is_direct_folder_load(message: str, snapshot) -> bool:
    data_directory = getattr(getattr(snapshot, "project_context", None), "data_directory", "")
    if not data_directory:
        return False
    text = _normalize(message)
    if not any(token in text for token in ("load", "import")):
        return False
    if not re.search(r"\b(?:las|dlis|lis)\b", text):
        return False
    return any(token in text for token in ("folder", "directory"))


async def _handle_direct_folder_load(message: str, deps: AgentDeps, push, snapshot, turn_id: str) -> bool:
    if not _is_direct_folder_load(message, snapshot):
        return False
    dry_run = any(token in _normalize(message) for token in ("dry run", "dry-run", "preview"))
    args = {"folder_path": None, "dry_run": dry_run}
    tool_call_id = f"{turn_id}_direct_load_files_from_folder"
    await push("tool", {
        "name": "load_files_from_folder",
        "tool_call_id": tool_call_id,
        "content": json.dumps({"args": args}, default=str),
        "status": "started",
    })
    try:
        ctx = RunContext(deps=deps, model=None, usage=None, prompt=message, messages=[], tool_name="load_files_from_folder")
        value = await load_files_from_folder(ctx, FolderLoadInput.model_validate(args))
    except Exception as exc:
        logger.warning("[%s] direct folder load failed", turn_id, exc_info=True)
        await push("tool", {
            "name": "load_files_from_folder",
            "tool_call_id": tool_call_id,
            "content": json.dumps({"error": str(exc)}, default=str),
            "status": "failed",
        })
        await push("assistant", {"content": str(exc), "tool_calls": []})
        await push("done", {})
        return True
    await push("tool", {
        "name": "load_files_from_folder",
        "tool_call_id": tool_call_id,
        "content": json.dumps(value, default=str),
        "status": "completed",
    })
    tool_results = [("load_files_from_folder", value)]
    if validation := validate_tool_result("load_files_from_folder", value):
        await push("validation", validation)
    text = value.get("summary") if isinstance(value, dict) else str(value)
    if not text:
        text = "Loaded the selected LAS/DLIS folder."
    await push("assistant", {"content": text, "tool_calls": []})
    if checkpoint := build_checkpoint(tool_results):
        await push("checkpoint", checkpoint)
    await push("done", {})
    return True


_CROSSPLOT_OPEN_RE = re.compile(
    r"\b([A-Za-z][A-Za-z0-9_/-]*)\s+(?:vs\.?|versus)\s+([A-Za-z][A-Za-z0-9_/-]*)\b",
    re.IGNORECASE,
)
_CROSSPLOT_FOLLOW_UP_CUES = ("same crossplot", "same plot", "this crossplot", "this plot", "active plot")


async def _handle_direct_crossplot_open(message: str, deps: AgentDeps, push, snapshot, turn_id: str) -> bool:
    """Open a fresh crossplot without the LLM: "NPHI vs RHOB crossplot for well L05-07".

    Fires only for an explicit X-vs-Y + well request that is not a follow-up
    edit to the active plot. Mirrors _handle_direct_histogram_open.
    """
    args = _crossplot_open_args(message, snapshot)
    if not args:
        return False
    tool_call_id = f"{turn_id}_direct_open_crossplot"
    await push("tool", {
        "name": "open_crossplot",
        "tool_call_id": tool_call_id,
        "content": json.dumps({"args": args}, default=str),
        "status": "started",
    })
    try:
        ctx = RunContext(deps=deps, model=None, usage=None, prompt=message, messages=[], tool_name="open_crossplot")
        value = await open_crossplot(ctx, CrossplotOpenInput.model_validate(args))
    except Exception as exc:
        logger.warning("[%s] direct crossplot open failed", turn_id, exc_info=True)
        await push("tool", {
            "name": "open_crossplot",
            "tool_call_id": tool_call_id,
            "content": json.dumps({"error": str(exc)}, default=str),
            "status": "failed",
        })
        await push("assistant", {"content": str(exc), "tool_calls": []})
        await push("done", {})
        return True
    await push("tool", {
        "name": "open_crossplot",
        "tool_call_id": tool_call_id,
        "content": json.dumps(value, default=str),
        "status": "completed",
    })
    if isinstance(value, dict) and value.get("ui_action"):
        await push("ui_action", {k: v for k, v in value.items() if k != "ui_action"})
    tool_results = [("open_crossplot", value)]
    if validation := validate_tool_result("open_crossplot", value):
        await push("validation", validation)
    text = summarize_tool_result("open_crossplot", value) or "Opened the crossplot."
    if suggestion := suggest_next(tool_results):
        text = f"{text}\n\n{suggestion}"
    await push("assistant", {"content": text, "tool_calls": []})
    if checkpoint := build_checkpoint(tool_results):
        await push("checkpoint", checkpoint)
    await push("done", {})
    return True


def _crossplot_open_args(message: str, snapshot) -> dict[str, Any] | None:
    text = _normalize(message)
    if "crossplot" not in text and "cross plot" not in text:
        return None
    crossplot = getattr(snapshot, "crossplot_context", None) if snapshot else None
    if getattr(crossplot, "chart_id", None) and any(cue in text for cue in _CROSSPLOT_FOLLOW_UP_CUES):
        return None
    match = _CROSSPLOT_OPEN_RE.search(message or "")
    if not match:
        return None
    refs = [m.group(1).rstrip(".,;:?!") for m in _WELL_REF_RE.finditer(message)]
    refs = [ref for ref in dict.fromkeys(refs) if ref]
    if not refs:
        return None
    x_term, y_term = match.group(1).strip(".,;:?!"), match.group(2).strip(".,;:?!")
    if not x_term or not y_term or x_term.lower() in _HISTOGRAM_CURVE_STOPWORDS or y_term.lower() in _HISTOGRAM_CURVE_STOPWORDS:
        return None
    return {"x_term": x_term, "y_term": y_term, "well_ids": refs}


async def _handle_direct_crossplot_endpoint(message: str, deps: AgentDeps, push, snapshot, turn_id: str) -> bool:
    crossplot = getattr(snapshot, "crossplot_context", None) if snapshot else None
    if not crossplot or not getattr(crossplot, "chart_id", None):
        return False
    match = _ENDPOINT_VALUE_RE.search(message or "")
    if not match:
        return False
    args = {
        "chart_id": crossplot.chart_id,
        "input_term": match.group(1),
        "endpoint_term": match.group(2),
        "value": float(match.group(3)),
        "scope": "all",
        # Preview only: this side channel bypasses the tool approval queue,
        # so it must never persist. The user commits explicitly in the UI.
        "commit": False,
    }
    tool_call_id = f"{turn_id}_direct_crossplot_endpoint"
    await push("tool", {
        "name": "set_crossplot_endpoint",
        "tool_call_id": tool_call_id,
        "content": json.dumps({"args": args}, default=str),
        "status": "started",
    })
    try:
        ctx = RunContext(deps=deps, model=None, usage=None, prompt=message, messages=[], tool_name="set_crossplot_endpoint")
        value = await set_crossplot_endpoint(ctx, CrossplotEndpointInput.model_validate(args))
    except Exception as exc:
        logger.warning("[%s] direct crossplot endpoint failed", turn_id, exc_info=True)
        await push("tool", {
            "name": "set_crossplot_endpoint",
            "tool_call_id": tool_call_id,
            "content": json.dumps({"error": str(exc)}, default=str),
            "status": "failed",
        })
        await push("assistant", {"content": str(exc), "tool_calls": []})
        await push("done", {})
        return True
    await push("tool", {
        "name": "set_crossplot_endpoint",
        "tool_call_id": tool_call_id,
        "content": json.dumps(value, default=str),
        "status": "completed",
    })
    if isinstance(value, dict) and value.get("ui_action"):
        await push("ui_action", {k: v for k, v in value.items() if k != "ui_action"})
    tool_results = [("set_crossplot_endpoint", value)]
    if validation := validate_tool_result("set_crossplot_endpoint", value):
        await push("validation", validation)
    text = summarize_tool_result("set_crossplot_endpoint", value) or "Previewed the endpoint on the active crossplot (not committed — commit it in the UI to persist)."
    if suggestion := suggest_next(tool_results):
        text = f"{text}\n\n{suggestion}"
    await push("assistant", {"content": text, "tool_calls": []})
    if checkpoint := build_checkpoint(tool_results):
        await push("checkpoint", checkpoint)
    await push("done", {})
    return True


async def _handle_direct_crossplot_append(message: str, deps: AgentDeps, push, snapshot, turn_id: str) -> bool:
    well_refs = _crossplot_append_well_refs(message, snapshot)
    if not well_refs:
        return False
    args = {"well_ids": well_refs, "mode": "append"}
    tool_call_id = f"{turn_id}_direct_crossplot_append"
    await push("tool", {
        "name": "set_crossplot_datasets",
        "tool_call_id": tool_call_id,
        "content": json.dumps({"args": args}, default=str),
        "status": "started",
    })
    try:
        ctx = RunContext(deps=deps, model=None, usage=None, prompt=message, messages=[], tool_name="set_crossplot_datasets")
        value = await set_crossplot_datasets(ctx, CrossplotDatasetInput.model_validate(args))
    except Exception as exc:
        logger.warning("[%s] direct crossplot append failed", turn_id, exc_info=True)
        await push("tool", {
            "name": "set_crossplot_datasets",
            "tool_call_id": tool_call_id,
            "content": json.dumps({"error": str(exc)}, default=str),
            "status": "failed",
        })
        await push("assistant", {"content": str(exc), "tool_calls": []})
        await push("done", {})
        return True
    await push("tool", {
        "name": "set_crossplot_datasets",
        "tool_call_id": tool_call_id,
        "content": json.dumps(value, default=str),
        "status": "completed",
    })
    if isinstance(value, dict) and value.get("ui_action"):
        await push("ui_action", {k: v for k, v in value.items() if k != "ui_action"})
    tool_results = [("set_crossplot_datasets", value)]
    if validation := validate_tool_result("set_crossplot_datasets", value):
        await push("validation", validation)
    text = summarize_tool_result("set_crossplot_datasets", value) or "Added the well to the active crossplot."
    if suggestion := suggest_next(tool_results):
        text = f"{text}\n\n{suggestion}"
    await push("assistant", {"content": text, "tool_calls": []})
    if checkpoint := build_checkpoint(tool_results):
        await push("checkpoint", checkpoint)
    await push("done", {})
    return True


def _crossplot_append_well_refs(message: str, snapshot) -> list[str]:
    crossplot = getattr(snapshot, "crossplot_context", None) if snapshot else None
    if not crossplot or not getattr(crossplot, "chart_id", None):
        return []
    text = _normalize(message)
    if "well " not in text:
        return []
    if not any(token in text for token in _APPEND_VERBS):
        return []
    if not any(token in text for token in _CROSSPLOT_APPEND_CUES):
        return []
    refs = [match.group(1).rstrip(".,;:?!") for match in _WELL_REF_RE.finditer(message)]
    return [ref for ref in dict.fromkeys(refs) if ref]


async def _handle_direct_histogram_append(message: str, deps: AgentDeps, push, snapshot, turn_id: str) -> bool:
    well_refs = _histogram_append_well_refs(message, snapshot)
    if not well_refs:
        return False
    args = {"well_ids": well_refs, "mode": "append"}
    histogram = getattr(snapshot, "histogram_context", None) if snapshot else None
    if getattr(histogram, "document_id", None):
        args["document_id"] = histogram.document_id
    tool_call_id = f"{turn_id}_direct_histogram_append"
    await push("tool", {
        "name": "set_histogram_datasets",
        "tool_call_id": tool_call_id,
        "content": json.dumps({"args": args}, default=str),
        "status": "started",
    })
    try:
        ctx = RunContext(deps=deps, model=None, usage=None, prompt=message, messages=[], tool_name="set_histogram_datasets")
        value = await set_histogram_datasets(ctx, HistogramDatasetInput.model_validate(args))
    except Exception as exc:
        logger.warning("[%s] direct histogram append failed", turn_id, exc_info=True)
        await push("tool", {
            "name": "set_histogram_datasets",
            "tool_call_id": tool_call_id,
            "content": json.dumps({"error": str(exc)}, default=str),
            "status": "failed",
        })
        await push("assistant", {"content": str(exc), "tool_calls": []})
        await push("done", {})
        return True
    await push("tool", {
        "name": "set_histogram_datasets",
        "tool_call_id": tool_call_id,
        "content": json.dumps(value, default=str),
        "status": "completed",
    })
    if isinstance(value, dict) and value.get("ui_action"):
        await push("ui_action", {k: v for k, v in value.items() if k != "ui_action"})
    tool_results = [("set_histogram_datasets", value)]
    if validation := validate_tool_result("set_histogram_datasets", value):
        await push("validation", validation)
    text = summarize_tool_result("set_histogram_datasets", value) or "Added the well to the active histogram."
    if suggestion := suggest_next(tool_results):
        text = f"{text}\n\n{suggestion}"
    await push("assistant", {"content": text, "tool_calls": []})
    if checkpoint := build_checkpoint(tool_results):
        await push("checkpoint", checkpoint)
    await push("done", {})
    return True


async def _handle_direct_histogram_open(message: str, deps: AgentDeps, push, turn_id: str) -> bool:
    args = _histogram_open_args(message)
    if not args:
        return False
    tool_call_id = f"{turn_id}_direct_histogram_open"
    await push("tool", {
        "name": "open_histogram",
        "tool_call_id": tool_call_id,
        "content": json.dumps({"args": args}, default=str),
        "status": "started",
    })
    try:
        ctx = RunContext(deps=deps, model=None, usage=None, prompt=message, messages=[], tool_name="open_histogram")
        value = await open_histogram(ctx, HistogramOpenInput.model_validate(args))
    except Exception as exc:
        logger.warning("[%s] direct histogram open failed", turn_id, exc_info=True)
        await push("tool", {
            "name": "open_histogram",
            "tool_call_id": tool_call_id,
            "content": json.dumps({"error": str(exc)}, default=str),
            "status": "failed",
        })
        await push("assistant", {"content": str(exc), "tool_calls": []})
        await push("done", {})
        return True
    await push("tool", {
        "name": "open_histogram",
        "tool_call_id": tool_call_id,
        "content": json.dumps(value, default=str),
        "status": "completed",
    })
    if isinstance(value, dict) and value.get("ui_action"):
        await push("ui_action", {k: v for k, v in value.items() if k != "ui_action"})
    tool_results = [("open_histogram", value)]
    if validation := validate_tool_result("open_histogram", value):
        await push("validation", validation)
    text = summarize_tool_result("open_histogram", value) or "Prepared the histogram."
    if suggestion := suggest_next(tool_results):
        text = f"{text}\n\n{suggestion}"
    await push("assistant", {"content": text, "tool_calls": []})
    if checkpoint := build_checkpoint(tool_results):
        await push("checkpoint", checkpoint)
    await push("done", {})
    return True


def _histogram_open_args(message: str) -> dict[str, Any] | None:
    text = _normalize(message)
    if "histogram" not in text:
        return None
    curve_term = _histogram_curve_term(message)
    if not curve_term:
        return None
    refs = [match.group(1).rstrip(".,;:?!") for match in _WELL_REF_RE.finditer(message)]
    args: dict[str, Any] = {"curve_term": curve_term}
    if refs:
        args["well_ids"] = list(dict.fromkeys(refs))
    return args


def _histogram_curve_term(message: str) -> str | None:
    for pattern in (
        r"\b([A-Za-z][A-Za-z0-9_/-]*)\s+histogram\b",
        r"\bhistogram\s+(?:of|for|from)?\s*([A-Za-z][A-Za-z0-9_/-]*)\b",
    ):
        match = re.search(pattern, message, flags=re.IGNORECASE)
        if not match:
            continue
        term = match.group(1).strip(".,;:?!")
        if term.lower() not in _HISTOGRAM_CURVE_STOPWORDS:
            return term
    return None


def _histogram_append_well_refs(message: str, snapshot) -> list[str]:
    histogram = getattr(snapshot, "histogram_context", None) if snapshot else None
    if not histogram or not getattr(histogram, "document_id", None):
        return []
    text = _normalize(message)
    if any(token in text for token in _CROSSPLOT_SPECIFIC_CUES):
        return []
    if "well " not in text:
        return []
    if not any(token in text for token in _APPEND_VERBS):
        return []
    if not any(token in text for token in _HISTOGRAM_APPEND_CUES):
        return []
    refs = [match.group(1).rstrip(".,;:?!") for match in _WELL_REF_RE.finditer(message)]
    return [ref for ref in dict.fromkeys(refs) if ref]


def _normalize(value: str) -> str:
    return " ".join((value or "").lower().split())
