from __future__ import annotations

import json
import re

from agent.error_text import provider_error_text
from agent.runtime_store import thread_store
from agent.slash_dispatch import dispatch_slash
from database.connection import get_db
from database.connection_project import get_active_project


def run_slash_in_thread(profile_id: str, thread_id: str, message: str) -> None:
    active = get_active_project()
    project_id = active.get("project_id", "")
    thread_store.get(thread_id) or thread_store.create(profile_id, thread_id, project_id=project_id)
    thread_store.reset_done(thread_id)
    _user(thread_id, message)
    try:
        with get_db.locked_connection() as conn:
            result = dispatch_slash(conn, message)
        _tool(thread_id, result)
        _assistant(thread_id, result.get("assistant") or "Command complete.")
        _continue_guidance(profile_id, thread_id, message, result)
    except Exception as exc:
        thread_store.event(thread_id, "error", {"message": provider_error_text(exc)})
    finally:
        thread_store.set_done(thread_id)
        thread_store.event(thread_id, "done", {})


def _extract_intake_params(message: str) -> dict:
    """Pull grounded parameters out of the slash message so the chained turn needs no history scavenging."""
    root = ""
    match = re.search(r"archive at\s+([^\n,;]+)", message or "", re.IGNORECASE)
    if match:
        root = match.group(1).strip().rstrip(".,;")
    wells = ""
    match = re.search(r"wells?\s*:\s*([^\n;]+)", message or "", re.IGNORECASE)
    if match:
        wells = match.group(1).strip().rstrip(".,;")
    return {"root": root, "wells": wells}


def _start_recon_session(params: dict) -> dict | None:
    """Start the recon survey server-side so the chained turn polls instead of choosing."""
    if not params.get("root"):
        return None
    try:
        from services.archive_intake import recon as recon_mod
        return recon_mod.start_recon(params["root"], wells=params.get("wells") or "")
    except (OSError, ValueError):
        return None


def _guidance_steps(result: dict) -> list[dict]:
    payload = result.get("tool_result") or {}
    return [
        row["result"] for row in payload.get("results") or []
        if isinstance(row, dict) and isinstance(row.get("result"), dict)
        and row["result"].get("status") == "guidance"
    ]


def _continue_guidance(profile_id: str, thread_id: str, message: str, result: dict) -> None:
    """Chain SOP guidance stages into the LLM loop so the runbook is worked, not just reported."""
    if result.get("tool_name") != "execute_sop_plan":
        return
    guides = _guidance_steps(result)
    if not guides:
        return
    from agent.chat_loop import _run_async
    from agent.store import get_profile
    from agent.tools import (
        get_archive_tools, get_catalog_tools, get_curve_tools, get_dlis_tools,
        get_import_tools, get_inventory_tools, get_skill_tools, get_sop_tools,
        get_vault_tools,
    )

    first = (guides[0].get("skill_id") or "").strip()
    params = _extract_intake_params(message)
    grounding = " ".join(
        part for part in [
            f"Archive root: {params['root']}." if params["root"] else "",
            f"Wells: {params['wells']}." if params["wells"] else "",
        ] if part
    )
    session = _start_recon_session(params)
    if session is not None:
        covered = ", ".join(
            (guide.get("skill_id") or "?").strip() for guide in guides[:3]
        )
        follow_up = (
            f"Work this intake runbook stage by stage ({len(guides)} stages), in order. {grounding} "
            f"The first stages — {covered} — are already covered: "
            f"a background survey is running — session {session['session_id']} "
            f"({session['status']}). Call wait_recon_status on it once, report the "
            f"per-well LAS and DLIS holdings, and mark {covered} done from "
            "the survey summary — do not scan, hash, or sweep again. Then work the "
            "remaining stages in order, calling get_skill on each stage id before "
            "using its tools."
        )
    else:
        follow_up = (
            f"Work this intake runbook stage by stage ({len(guides)} stages), in order. {grounding} "
            f"Begin at stage 1 ({first}): call get_skill {first}, then start exactly "
            "one background survey with start_archive_recon and wait for it in one "
            "call with wait_recon_status — never poll get_recon_status in a loop. "
            "Then work the remaining stages in order, calling get_skill on each "
            "stage id before using its tools."
        )
    follow_up += (
        " Stage order: "
        + ", ".join((guide.get("skill_id") or "?").strip() for guide in guides)
        + ". Honor skip_when. When every remaining stage is done, or a stage needs "
        "approval or a user answer, write a summary of what each stage found and "
        "what is still blocked. Never end silently."
    )
    # Every non-approval stage tool goes in: a stage the model cannot call
    # is a stage it can only narrate. Writes stay approval-gated so the
    # load stage still stops for the user inside the chained turn.
    kickoff_names = {
        "get_skill", "list_skills", "start_archive_recon", "wait_recon_status",
        "get_recon_status", "scan_archive", "hash_archive_files",
        "sweep_las_headers", "list_vault_files", "store_vault_file",
        "analyze_las", "analyze_dlis", "inventory_dlis_holdings",
        "resolve_columns", "browse_pwls", "learn_alias", "commit_log",
        "commit_import", "list_wells", "list_datasets", "list_curves",
        "read_curve_data", "get_coverage_matrix", "list_sops",
    }
    kickoff = [
        tool for tool in (
            *get_skill_tools(), *get_archive_tools(), *get_inventory_tools(),
            *get_curve_tools(), *get_catalog_tools(), *get_dlis_tools(),
            *get_vault_tools(), *get_import_tools(), *get_sop_tools(),
        )
        if tool.name in kickoff_names
    ]
    _run_async(thread_id, get_profile(profile_id), follow_up, None, tools=kickoff)


def _user(thread_id: str, message: str) -> None:
    thread_store.append_message(thread_id, {"role": "user", "content": message})
    thread_store.event(thread_id, "user", {"content": message})


def _tool(thread_id: str, result: dict) -> None:
    name = result.get("tool_name")
    if not name:
        return
    payload = {
        "tool_call_id": f"slash:{thread_id}",
        "name": name,
        "status": "completed" if result.get("status") == "done" else "error",
        "content": json.dumps(result.get("tool_result") or result, default=str),
    }
    thread_store.event(thread_id, "tool", payload)


def _assistant(thread_id: str, content: str) -> None:
    thread_store.append_message(thread_id, {"role": "assistant", "content": content})
    thread_store.event(thread_id, "assistant", {"content": content})
    thread = thread_store.get(thread_id) or {}
    if not thread.get("title"):
        thread_store.set_title(thread_id, content[:60].replace("\n", " "))
