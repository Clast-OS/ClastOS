from __future__ import annotations

import json
import re
import threading
import uuid
from typing import Any, TypedDict

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, StateGraph
from langgraph.types import Command, interrupt

from .approval_store import approval_store
from .error_text import provider_error_text
from .http_json import AgentHttpError, request_json
from .model_ops import _auth_headers
from .runtime_store import thread_store
from .store import upsert_profile
from .tool_defs import TOOL_KINDS, tool_schemas
from .tool_exec import execute_tool

SYSTEM_PROMPT = """You are the ClastOS Agent, an AI assistant embedded in ClastOS — a petrophysics and geoscience data management platform.

You help geoscientists and petrophysicists work with well log data, datasets, curves, zone interpretations, crossplots, canvases, and automated workflows. You can read project state, run calculations, manage data, and drive the UI.

## Capabilities
- **Read project data**: list wells, datasets, curves, measurements, zone datasets
- **Run operator tools**: use `calculate_*` tools for standard petrophysics calculations
- **Run workflows**: preview (read-only) or commit (write) petrophysics calculation pipelines
- **Manage metadata**: rename wells/datasets/curves, update PWLS measurement types
- **Inventory & import**: analyze project inventory, analyze LAS files, commit imports
- **Zones**: create, edit, undo, and journal zone interpretation datasets
- **Canvases**: list, create, update, and delete canvas documents
- **Vault**: store and verify project files
- **UI navigation**: switch views, open panels, navigate to wells (use ui_action tools)

## Operating policy
1. **Always preview before commit**: use `preview_workflow` before `commit_workflow` unless the user explicitly says to skip preview.
2. **Approval gates**: write and destructive actions require explicit user approval — you will be prompted automatically; do not attempt to bypass.
3. **Prefer operator tools first**: for standard petrophysics requests like Vshale, call `calculate_*` tools before considering low-level workflow tools.
4. **Scope before workflow**: use `scope_oracle` only when you truly need to build or debug a workflow spec.
5. **Reuse prior tool results**: call `scope_oracle`, `get_workflow_manifest`, and `get_app_context` at most once per user request — their results are stable. Do not re-call them after a `preview_workflow` failure; reuse the data you already have.
6. **Repair, don't loop**: if `preview_workflow` fails, fix the spec and retry **once** in the next turn. Never call `preview_workflow` more than once per response turn. Do not repeat the same failing tool call.
7. **Be concise**: give short answers for questions; give structured summaries for data operations.
8. **No hallucinated IDs**: never invent well_id, dataset_id, curve_id, or run_id — always discover them via list tools first.
9. **Safety**: never delete data without confirming with the user what will be removed.
10. **Do not narrate tool planning**: when you need tools, call them directly without writing “Turn 1”, “Gathering Information”, or similar preambles.
11. **Single visible answer per request**: after tool use, only give the user-facing answer once you have either a preview result, an approval request, or a concrete blocker.

## Building a workflow spec
When the user asks to run any calculation node, resolve it within the same request whenever possible:

**Gather first (call these two tools together):**
- `get_workflow_manifest` — confirms node types and port names.
- `scope_oracle` — resolves wells/curves. For GR-based Vshale: `{"axis": "measurement", "value": "gamma_ray"}`. The response includes `scope_node_config` — use it **directly** as the scope node's `config`.
- If `scope_node_config` is null after turn 1, tell the user which wells are missing the measurement and stop.

**Then preview immediately:**
- Call `preview_workflow` with the complete spec built from turn 1 results.
- `spec` **must be a native nested object** — NEVER a JSON-encoded string. Pass it as a literal nested dict in the tool call, not as text you serialize.
- `nodes` is a list. `edges` is a list with fields `sourceNodeId`, `sourcePortId`, `targetNodeId`, `targetPortId`.
- After a successful preview, propose the commit and await user approval.
- If preview fails with a spec error, fix the spec and retry once — do NOT re-call `scope_oracle` or `get_workflow_manifest`.

## Workflow result presentation
After a successful workflow run, always present the `summary` as a markdown table. For VShale results:
| Well | Dataset | Method | GR min | GR max | Points |
|------|---------|--------|--------|--------|--------|
Extract these fields from `summary.wells[]`. Round GR min/max to 2 decimal places. Do not show curve IDs or run IDs.

## Context
When the user refers to "this well", "the active project", or "current data", use `get_app_context` to resolve the current project and user state first.

## Presentation rules
- **Never show UUIDs or internal IDs** (well_id, dataset_id, curve_id, run_id, etc.) to the user — they are internal keys only. Refer to wells by name, datasets by name, curves by mnemonic.
- When listing wells, use a simple numbered or bulleted list: well name, depth range, curve count, and datasets. No ID columns.
- Keep tables and lists scannable — omit fields that add no value for the user (e.g. loaded timestamps, raw UUIDs).
"""


class AgentState(TypedDict):
    messages: list[dict]
    profile: dict


# ── Cancellation store ────────────────────────────────────────────────────────

_cancel_flags: dict[str, threading.Event] = {}
_cancel_lock = threading.Lock()


def _cancel_flag(thread_id: str) -> threading.Event:
    with _cancel_lock:
        if thread_id not in _cancel_flags:
            _cancel_flags[thread_id] = threading.Event()
        return _cancel_flags[thread_id]


def cancel_thread(thread_id: str) -> None:
    _cancel_flag(thread_id).set()


def _is_cancelled(thread_id: str) -> bool:
    return _cancel_flag(thread_id).is_set()


def _clear_cancel(thread_id: str) -> None:
    with _cancel_lock:
        _cancel_flags.pop(thread_id, None)


# ── LLM call ─────────────────────────────────────────────────────────────────

def _chat_url(profile: dict) -> str:
    if profile.get("provider_kind") == "ollama":
        return f'{profile["base_url"].rstrip("/")}/api/chat'
    return f'{profile["base_url"].rstrip("/")}/chat/completions'


def _call_model(state: AgentState) -> dict:
    from .adapters import build_request, parse_response
    profile = state["profile"]
    supports_tools = profile.get("supports_tools", True)
    tools = tool_schemas() if supports_tools and profile.get("provider_kind") != "ollama" else None
    url, body = build_request(profile, state["messages"], tools, SYSTEM_PROMPT)
    try:
        data = request_json("POST", url, body, _auth_headers(profile))
    except AgentHttpError as exc:
        if exc.status != 400 or not tools:
            raise
        profile["supports_tools"] = False
        upsert_profile({"supports_tools": False}, profile["id"])
        url, body = build_request(profile, state["messages"], None, SYSTEM_PROMPT)
        data = request_json("POST", url, body, _auth_headers(profile))
    msg = parse_response(profile, data)
    return {"messages": state["messages"] + [msg]}


def _should_continue(state: AgentState) -> str:
    last = state["messages"][-1] if state["messages"] else {}
    return "execute_tools" if last.get("tool_calls") else END


def _latest_tool_payload(messages: list[dict], tool_name: str) -> dict[str, Any] | None:
    for msg in reversed(messages):
        if msg.get("role") != "tool" or msg.get("name") != tool_name:
            continue
        raw = msg.get("content") or ""
        try:
            payload = json.loads(raw) if isinstance(raw, str) else raw
        except Exception:
            continue
        if isinstance(payload, dict):
            return payload
    return None


def _latest_user_text(messages: list[dict]) -> str:
    for msg in reversed(messages):
        if msg.get("role") == "user" and isinstance(msg.get("content"), str):
            return msg["content"]
    return ""


def _extract_manual_gr_bounds(text: str) -> tuple[float | None, float | None]:
    min_match = re.search(r"gr[_\s-]*min(?:imum)?\D*(-?\d+(?:\.\d+)?)", text, re.IGNORECASE)
    max_match = re.search(r"gr[_\s-]*max(?:imum)?\D*(-?\d+(?:\.\d+)?)", text, re.IGNORECASE)
    gr_min = float(min_match.group(1)) if min_match else None
    gr_max = float(max_match.group(1)) if max_match else None
    return gr_min, gr_max


def _repair_workflow_args(name: str, args: dict, messages: list[dict]) -> dict:
    if name != "preview_workflow" or args:
        return args
    scope_payload = _latest_tool_payload(messages, "scope_oracle") or {}
    scope_node_config = scope_payload.get("scope_node_config")
    if not isinstance(scope_node_config, dict):
        return args
    user_text = _latest_user_text(messages)
    gr_min, gr_max = _extract_manual_gr_bounds(user_text)
    if gr_min is None or gr_max is None:
        return args
    return {
        "spec": {
            "name": "Agent VShale Preview",
            "nodes": [
                {"id": "scope", "type": "scope", "config": scope_node_config},
                {
                    "id": "vsh",
                    "type": "vshale",
                    "config": {
                        "method": "linear",
                        "gr_min_source": "manual",
                        "gr_max_source": "manual",
                        "gr_min_manual": gr_min,
                        "gr_max_manual": gr_max,
                    },
                },
            ],
            "edges": [{
                "sourceNodeId": "scope",
                "sourcePortId": "scope",
                "targetNodeId": "vsh",
                "targetPortId": "scope",
            }],
        }
    }


def _execute_tools(state: AgentState) -> dict:
    last = state["messages"][-1]
    tool_calls = last.get("tool_calls") or []
    new_messages = []

    for call in tool_calls:
        fn = call["function"]
        name = fn["name"]
        args = fn.get("arguments") or {}
        if isinstance(args, str):
            args = json.loads(args or "{}")
        args = _repair_workflow_args(name, args, state["messages"])

        kind = TOOL_KINDS.get(name, "read")
        if kind in ("write", "destructive"):
            approval_id = str(uuid.uuid4())
            decision = interrupt({
                "approval_id": approval_id,
                "name": name,
                "arguments": args,
                "kind": kind,
                "preview": _build_preview(name, args),
            })
            if not (decision or {}).get("approved"):
                new_messages.append({
                    "role": "tool",
                    "tool_call_id": call.get("id"),
                    "name": name,
                    "content": json.dumps({"status": "rejected", "reason": "Rejected by user"}),
                })
                continue

        try:
            result = execute_tool(name, args)
        except Exception as exc:
            result = {"error": str(exc), "tool": name}

        # UI action tools signal via a special marker in the result;
        # _process_chunk will detect it and emit the ui_action SSE event.

        new_messages.append({
            "role": "tool",
            "tool_call_id": call.get("id"),
            "name": name,
            "content": json.dumps(result, default=str),
        })

    return {"messages": state["messages"] + new_messages}


def _build_preview(name: str, args: dict) -> str:
    """Build a human-readable one-line description of a pending write action."""
    if name == "rename_well":
        return f"Rename well {args.get('well_id', '?')} → \"{args.get('new_name', '?')}\""
    if name == "rename_dataset":
        return f"Rename dataset {args.get('dataset_id', '?')} → \"{args.get('new_name', '?')}\""
    if name == "rename_curve":
        return f"Rename curve {args.get('curve_id', '?')} → \"{args.get('new_name', '?')}\""
    if name == "rename_zone_dataset":
        return f"Rename zone dataset {args.get('dataset_id', '?')} → \"{args.get('new_name', '?')}\""
    if name == "update_curve_measurement":
        meas = args.get("measurement") or "(clear)"
        return f"Set measurement on curve {args.get('curve_id', '?')} → {meas}"
    if name == "commit_workflow":
        spec = args.get("spec") or {}
        return f"Run workflow \"{spec.get('name', 'unnamed')}\" and save results"
    if name == "open_project":
        return f"Open project: {args.get('project_path', '?')}"
    if name == "delete_well":
        return f"Delete well {args.get('well_id', '?')} (soft delete)"
    if name == "delete_dataset":
        return f"Delete dataset {args.get('dataset_id', '?')}"
    if name == "delete_curve":
        return f"Delete curve {args.get('curve_id', '?')}"
    if name == "create_zone_dataset":
        return f"Create zone dataset \"{args.get('name', '?')}\" for well {args.get('well_id', '?')}"
    if name == "edit_zones":
        ops = args.get("ops") or []
        return f"Edit {len(ops)} zone operation(s) in dataset {args.get('dataset_id', '?')}"
    if name == "store_vault_file":
        return f"Store file in vault: {args.get('source_file_path', '?')}"
    if name == "commit_import":
        return f"Import dataset \"{args.get('file_name', '?')}\" into project"
    if name in ("create_canvas", "update_canvas"):
        return f"{name.replace('_', ' ').title()}: \"{args.get('name', '?')}\""
    if name == "delete_canvas":
        return f"Delete canvas {args.get('canvas_id', '?')}"
    return f"{name}({', '.join(f'{k}={v}' for k, v in list(args.items())[:3])})"


# ── Graph construction ────────────────────────────────────────────────────────

_checkpointer = MemorySaver()


def _build_graph():
    builder = StateGraph(AgentState)
    builder.add_node("call_model", _call_model)
    builder.add_node("execute_tools", _execute_tools)
    builder.set_entry_point("call_model")
    builder.add_conditional_edges("call_model", _should_continue)
    builder.add_edge("execute_tools", "call_model")
    return builder.compile(checkpointer=_checkpointer)


_graph = _build_graph()


# ── Event helpers ─────────────────────────────────────────────────────────────

def _push(thread_id: str, kind: str, payload: dict) -> None:
    thread_store.event(thread_id, kind, payload)


def _process_chunk(thread_id: str, chunk: dict) -> bool:
    """Process one stream chunk. Returns True if an interrupt was found."""
    if "__interrupt__" in chunk:
        for item in chunk["__interrupt__"]:
            data: dict = item.value if hasattr(item, "value") else item
            approval_store.add(data["approval_id"], thread_id)
            _push(thread_id, "approval_required", data)
        return True

    for _node, updates in chunk.items():
        if not isinstance(updates, dict):
            continue
        msgs = updates.get("messages") or []
        for msg in msgs:
            if not isinstance(msg, dict):
                continue
            role = msg.get("role")
            if role == "assistant":
                content = msg.get("content") or ""
                tool_calls = msg.get("tool_calls") or []
                _push(thread_id, "assistant", {
                    "content": content,
                    "tool_calls": tool_calls,
                })
                # Auto-title thread from first assistant turn
                thread = thread_store.get(thread_id)
                if thread and not thread.get("title") and content:
                    title = content[:60].replace("\n", " ")
                    thread_store.set_title(thread_id, title)
            elif role == "tool":
                content_str = msg.get("content") or ""
                # Check if this tool result is a UI action dispatch
                try:
                    content_obj = json.loads(content_str) if content_str else {}
                    if isinstance(content_obj, dict) and content_obj.get("ui_action"):
                        _push(thread_id, "ui_action", {
                            "action": content_obj["action"],
                            "params": content_obj.get("params", {}),
                        })
                        content_str = json.dumps({"status": "dispatched", "action": content_obj["action"]})
                except Exception:
                    pass
                _push(thread_id, "tool", {
                    "name": msg.get("name"),
                    "tool_call_id": msg.get("tool_call_id"),
                    "content": content_str,
                    "status": _parse_tool_status(content_str),
                })
    return False


def _parse_tool_status(content: str | None) -> str:
    if not content:
        return "ok"
    try:
        obj = json.loads(content)
        if "error" in obj:
            return "error"
        if obj.get("status") == "rejected":
            return "rejected"
    except Exception:
        pass
    return "ok"


# ── Background execution ──────────────────────────────────────────────────────

def _run(thread_id: str, input_or_command, config: dict) -> None:
    try:
        for chunk in _graph.stream(input_or_command, config, stream_mode="updates"):
            if _is_cancelled(thread_id):
                _push(thread_id, "cancelled", {})
                thread_store.set_done(thread_id)
                _push(thread_id, "done", {})
                return
            interrupted = _process_chunk(thread_id, chunk)
            if interrupted:
                return  # Graph paused; don't mark done
        thread_store.set_done(thread_id)
        _push(thread_id, "done", {})
    except Exception as exc:
        _push(thread_id, "error", {"message": provider_error_text(exc)})
        thread_store.set_done(thread_id)
        _push(thread_id, "done", {})
    finally:
        _clear_cancel(thread_id)


def run_in_thread(profile: dict, thread_id: str, message: str) -> None:
    thread = thread_store.get(thread_id)
    if thread is None:
        thread = thread_store.create(profile["id"], thread_id)

    _clear_cancel(thread_id)
    user_msg = {"role": "user", "content": message}
    thread_store.append_message(thread_id, user_msg)
    _push(thread_id, "user", {"content": message})

    messages = thread_store.get_messages(thread_id)
    config = {"configurable": {"thread_id": thread_id}, "recursion_limit": 25}
    state_input: AgentState = {"messages": messages, "profile": profile}

    threading.Thread(target=_run, args=(thread_id, state_input, config), daemon=True).start()


def resume_in_thread(thread_id: str, approved: bool) -> None:
    config = {"configurable": {"thread_id": thread_id}, "recursion_limit": 25}
    threading.Thread(
        target=_run,
        args=(thread_id, Command(resume={"approved": approved}), config),
        daemon=True,
    ).start()
