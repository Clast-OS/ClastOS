from __future__ import annotations

import json
import re

from agent.error_text import provider_error_text
from agent.runtime_store import thread_store
from agent.slash_dispatch import dispatch_slash
from database.connection import get_db
from database.connection_project import get_active_project

# Tools every chained stage turn needs beyond the stage's own uses_tools:
# get_skill to honor the skill contract, and the recon pollers so a stage
# that wants archive-wide numbers can reuse the kickoff survey.
_STAGE_BASE_TOOLS = ("get_skill", "wait_recon_status", "get_recon_status")


def run_slash_in_thread(profile_id: str, thread_id: str, message: str) -> None:
    active = get_active_project()
    project_id = active.get("project_id", "")
    thread_store.get(thread_id) or thread_store.create(profile_id, thread_id, project_id=project_id)
    thread_store.reset_done(thread_id)
    _user(thread_id, message)
    try:
        with get_db.locked_connection() as conn:
            result = dispatch_slash(conn, message)
        if result.get("status") == "needs_agent":
            _assistant(thread_id, result.get("assistant") or "Command complete.")
            _run_as_agent_turn(profile_id, thread_id, message)
            return
        _tool(thread_id, result)
        _assistant(thread_id, result.get("assistant") or "Command complete.")
        _continue_guidance(profile_id, thread_id, message, result)
    except Exception as exc:
        thread_store.event(thread_id, "error", {"message": provider_error_text(exc)})
    finally:
        thread_store.set_done(thread_id)
        thread_store.event(thread_id, "done", {})


def _run_as_agent_turn(profile_id: str, thread_id: str, message: str) -> None:
    """Fall back to a normal model turn so approval-gated tools apply.

    Used when a slash command resolves to an SOP that can write: the model then
    reaches the same tool through the ordinary runtime, where PydanticAI defers
    it and the user gets an approval card.
    """
    import api.agent as agent_api

    profile = agent_api.get_profile(profile_id)
    agent_api.run_in_thread(profile, thread_id, message)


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
    """Start the recon survey server-side so stage turns poll instead of choosing."""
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
    """Chain SOP guidance stages into the LLM loop so the runbook is worked, not just reported.

    The runbook is executed as one small turn per stage: each turn carries only
    that stage's tools, which keeps the prompt inside a small local model's
    context window (the 23-tool mega-turn silently lost its tail on Ollama's
    OpenAI endpoint). Archive reconnaissance is not a model turn at all: the
    survey runs server-side and its holdings report is posted deterministically.
    """
    if result.get("tool_name") != "execute_sop_plan":
        return
    guides = _guidance_steps(result)
    if not guides:
        return
    from services.archive_intake.recon import stages_covered_by_survey

    params = _extract_intake_params(message)
    session = _start_recon_session(params)
    stage_ids = [(guide.get("skill_id") or "").strip() for guide in guides]
    covered: set[str] = set()
    survey_note = ""
    if session is not None:
        outcome = _await_survey(thread_id, session)
        if outcome == "failed":
            return  # survey failed: reported to the user, chain stops
        if outcome == "ok":
            covered = set(stages_covered_by_survey(stage_ids))
        else:
            # Survey still running: do not skip its stages; the first stage turn
            # blocks on wait_recon_status instead of rescanning.
            survey_note = (
                f" Survey session {session['session_id']} is still running: calling "
                "wait_recon_status on it blocks until the archive summary is ready — "
                "use it instead of rescanning."
            )
    first = next((i for i, sid in enumerate(stage_ids) if sid not in covered), len(stage_ids))
    _stage_turns(profile_id, thread_id, guides, params, session, first, survey_note)


def _await_survey(thread_id: str, session: dict) -> str:
    """Block until the kickoff survey finishes, then post its holdings report.

    Returns "ok" (report posted, covered stages can be skipped), "pending"
    (still running: stage turns must poll), or "failed" (already reported).
    """
    from services.archive_intake.recon import wait_recon_status

    try:
        status = wait_recon_status(session["session_id"], timeout_seconds=300)
    except Exception as exc:  # unknown session / filesystem error
        _assistant(thread_id, f"Archive survey failed to report: {provider_error_text(exc)}")
        return "failed"
    if "failed" in str(status.get("phase", "")):
        _assistant(
            thread_id,
            f"Archive survey session {session['session_id']} failed during "
            f"{status.get('phase')}. Nothing was scanned end to end, so the intake "
            "stops here — check the archive path and backend logs, then rerun "
            "/big-intake.",
        )
        return "failed"
    summary = status.get("summary")
    if summary is None:
        _assistant(
            thread_id,
            f"Archive survey session {session['session_id']} is still running "
            f"({status.get('phase') or 'starting'}). Stage turns will poll it with "
            "wait_recon_status instead of rescanning.",
        )
        return "pending"
    _assistant(thread_id, _survey_report(summary))
    return "ok"


def _survey_report(summary: dict) -> str:
    """Render the per-well LAS/DLIS holdings so the report needs no model generation."""
    wells = summary.get("wells") or []
    lines = [
        f"Archive survey complete — {summary.get('root') or ''}.",
        (
            f"Files: {summary.get('total_files', 0)} ({_gb(summary.get('total_bytes'))}) · "
            f"LAS swept: {summary.get('las_swept', 0)} ({summary.get('las_errors', 0)} parse errors) · "
            f"duplicate groups: {summary.get('duplicate_groups', 0)} · wells: {len(wells)}."
        ),
        "Per-well LAS and DLIS holdings:",
    ]
    for well in wells:
        depths = _depths(well)
        families = ", ".join(well.get("families") or []) or "none swept"
        lines.append(
            f"- {well.get('well') or 'Unknown'} — LAS {well.get('n_las', 0)}, "
            f"DLIS {well.get('n_dlis', 0)} — {depths} — curves: {families}."
        )
    return "\n".join(lines)


def _gb(total_bytes) -> str:
    try:
        value = float(total_bytes or 0)
    except (TypeError, ValueError):
        return "0 GB"
    return f"{value / 1_000_000_000:.2f} GB"


def _depths(well: dict) -> str:
    start, stop = well.get("depth_from"), well.get("depth_to")
    if isinstance(start, (int, float)) and isinstance(stop, (int, float)):
        return f"depths {start:g}-{stop:g}"
    return "depths n/a"


def _seed_tools_by_name() -> dict[str, list[str]]:
    from services.skills import list_skills

    return {
        (skill.get("id") or "").strip(): [str(name) for name in skill.get("uses_tools") or []]
        for skill in list_skills()
    }


def _stage_tools(stage_id: str, tools_by_name: dict[str, list[str]]) -> list:
    """Build the toolset for one stage: its skill contract plus the base pollers."""
    from agent.tools import (
        get_archive_tools, get_catalog_tools, get_curve_tools, get_dlis_tools,
        get_import_tools, get_inventory_tools, get_skill_tools, get_sop_tools,
        get_vault_tools,
        get_ocr_tools, get_inventory_probe_tools, get_inventory_recommendation_tools,
    )

    names = set(_STAGE_BASE_TOOLS)
    names.update(tools_by_name.get(stage_id) or [])
    pool = (
        *get_skill_tools(), *get_archive_tools(), *get_inventory_tools(),
        *get_curve_tools(), *get_catalog_tools(), *get_dlis_tools(),
        *get_vault_tools(), *get_import_tools(), *get_sop_tools(),
        *get_ocr_tools(), *get_inventory_probe_tools(), *get_inventory_recommendation_tools(),
    )
    return [tool for tool in pool if tool.name in names]


def _stage_prompt(guides: list[dict], index: int, params: dict, survey_note: str) -> str:
    stage_id = (guides[index].get("skill_id") or "?").strip()
    grounding = " ".join(
        part for part in [
            f"Archive root: {params['root']}." if params["root"] else "",
            f"Wells: {params['wells']}." if params["wells"] else "",
        ] if part
    )
    order = " -> ".join((guide.get("skill_id") or "?").strip() for guide in guides)
    head = f"Continue the runbook. {grounding} Full stage order: {order}. Honor each stage's skip_when.{survey_note} "
    approval = (
        " For the load stage: every commit_log / commit_import / store_vault_file call "
        "needs the user's approval, so present the batch plan and wait."
        if stage_id.startswith("load") else ""
    )
    return (
        f"{head}Your current stage: {index + 1} of {len(guides)} — {stage_id}. "
        f"Call get_skill {stage_id} first, then use only its listed tools to complete the stage."
        f"{approval} When the stage is done, write one short paragraph: what the stage found "
        "(with concrete numbers) and what the next stage is. Do not skip ahead, do not redo "
        "earlier stages, never end silently."
    )


def _stage_turns(profile_id: str, thread_id: str, guides: list[dict], params: dict,
                 session: dict | None, index: int, survey_note: str = "") -> None:
    """Run the remaining stages one turn each, stopping on error, cancel, or approval."""
    from agent.chat_loop import _run_async
    from agent.store import get_profile

    tools_by_name = _seed_tools_by_name()
    while index < len(guides):
        stage_id = (guides[index].get("skill_id") or "?").strip()
        follow_up = _stage_prompt(guides, index, params, survey_note)
        _user(thread_id, follow_up)
        before = len((thread_store.get(thread_id) or {}).get("events") or [])
        _run_async(thread_id, get_profile(profile_id), follow_up, None,
                   tools=_stage_tools(stage_id, tools_by_name))
        outcome = _turn_outcome(before, thread_id)
        if outcome != "ok":
            return  # error/cancel already reported; approval pauses for the user
        index += 1


def _turn_outcome(events_before: int, thread_id: str) -> str:
    """Classify the turn that just finished from the events it appended."""
    events = (thread_store.get(thread_id) or {}).get("events") or []
    kinds = [event.get("kind") for event in events[events_before:]]
    if "error" in kinds:
        return "error"
    if "cancelled" in kinds:
        return "cancelled"
    if "approval_required" in kinds:
        return "approval"
    return "ok"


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
