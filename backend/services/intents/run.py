"""Preview and execute an inventory intent.

``preview_intent`` is the user-facing answer to "what would this actually do?"
and writes nothing. ``execute_intent`` is the only writer in this module and
carries the same scope-hash drift guard as ``services.sops.execution``: the
plan is recompiled after execution and a mismatch is reported as ``drifted``
rather than silently accepted.

Actual curve and document loading is the import pipeline's job, not this
module's. ``execute_intent`` records that the intent was dispatched and hands
the agent the concrete file and curve list; ``commit_log`` / ``commit_import``
remain approval-gated, so nothing reaches the database without a second,
explicit confirmation.
"""
from __future__ import annotations

import hashlib
import json
import uuid
from typing import Any

from database.connection_project import get_active_project
from services.archive_intake.scan import resolve_root

from .compile import compile_intent
from .models import IntentSpec
from .paths import write_active_intent_id
from .registry import get_intent_spec, list_intents

DIGITAL_LOG_EXTS = ("las", "dlis", "lis")


def preview_intent(conn, intent_id: str, *, source_id: str | None = None) -> dict[str, Any]:
    """Compile an intent into a plan. Read-only, and safe to call on every keystroke."""
    spec = get_intent_spec(intent_id)
    if spec is None:
        return {
            "status": "not_found",
            "blockers": [f"Intent {intent_id!r} was not found. Pick one from the list."],
        }
    return _plan(conn, spec, source_id=source_id)


def preview_spec(conn, spec: IntentSpec, *, source_id: str | None = None) -> dict[str, Any]:
    return _plan(conn, spec, source_id=source_id)


def execute_intent(conn, intent_id: str, *, source_id: str | None = None) -> dict[str, Any]:
    """Dispatch a compiled intent. Callers must hold an approval for this call."""
    plan = preview_intent(conn, intent_id, source_id=source_id)
    if plan["status"] != "ready":
        return {
            "status": "blocked",
            "intent_id": intent_id,
            "action": plan.get("intent", {}).get("action"),
            "plan": plan,
            "dispatched": [],
            "summary": "Nothing ran: " + "; ".join(plan.get("blockers") or ["the intent could not be compiled."]),
        }

    approved_hash = _plan_hash(plan)
    dispatched = _dispatch(plan)
    # Nothing is written here, so this cannot drift from our own writes. It does
    # catch the catalog changing underneath us — a recon thread finishing, say —
    # in which case the plan the user agreed to is no longer the plan on disk.
    current = _plan_hash(preview_intent(conn, intent_id, source_id=source_id))
    if current != approved_hash:
        return {
            "status": "drifted",
            "intent_id": plan["intent"]["id"],
            "action": plan["intent"]["action"],
            "plan": plan,
            "dispatched": dispatched,
            "summary": "The inventory changed while this ran, so the result was not accepted.",
        }

    return {
        "status": "done",
        "intent_id": plan["intent"]["id"],
        "action": plan["intent"]["action"],
        "plan": plan,
        "dispatched": dispatched,
        "summary": _dispatch_summary(plan, dispatched),
    }


def activate_intent(intent_id: str | None) -> dict[str, Any]:
    """Remember the project's chosen intent so the agent sees it every turn."""
    if intent_id is None:
        write_active_intent_id(None)
        return {"status": "cleared", "intent_id": None}
    if get_intent_spec(intent_id) is None:
        raise ValueError(f"Intent {intent_id!r} was not found. Pick one from the list.")
    write_active_intent_id(intent_id)
    return {"status": "active", "intent_id": intent_id}


def active_intent_summary() -> dict[str, Any] | None:
    from .paths import read_active_intent_id

    intent_id = read_active_intent_id()
    if not intent_id:
        return None
    for row in list_intents():
        if row["id"] == intent_id:
            return {
                "id": row["id"], "name": row["name"], "action": row["action"],
                "scope": row["scope"], "path": row["path"],
            }
    return None


# --- helpers ----------------------------------------------------------------

def _plan(conn, spec: IntentSpec, *, source_id: str | None) -> dict[str, Any]:
    plan = compile_intent(conn, spec, source_id=source_id)
    plan["intent"]["root"] = spec.sources.root
    plan["intent"]["scope"] = spec.scope.model_dump()
    plan["intent"]["targets"] = [target.model_dump() for target in spec.targets]
    plan["root_check"] = _root_check(spec)
    if plan["root_check"]["error"] and "This intent has no archive folder set." not in plan["blockers"]:
        plan["blockers"].append(plan["root_check"]["error"])
        plan["status"] = "blocked"
    return plan


def _root_check(spec: IntentSpec) -> dict[str, Any]:
    if not spec.sources.root:
        return {"root": "", "resolved": "", "exists": False, "error": ""}
    try:
        resolved = str(resolve_root(spec.sources.root))
    except ValueError as exc:
        return {"root": spec.sources.root, "resolved": "", "exists": False, "error": str(exc)}
    from pathlib import Path

    if not Path(resolved).is_dir():
        return {
            "root": spec.sources.root, "resolved": resolved, "exists": False,
            "error": f"The folder {spec.sources.root} could not be found.",
        }
    return {"root": spec.sources.root, "resolved": resolved, "exists": True, "error": ""}


def _dispatch(plan: dict[str, Any]) -> list[dict[str, Any]]:
    """Turn a plan into the concrete work list the import pipeline consumes.

    ``report`` dispatches nothing at all — that is the whole point of it being
    the default action. ``stage`` carries the selected document paths.
    ``load`` carries the selected measurements per well and marks every row
    ``needs_commit``, because selecting a curve is not the same as writing it.
    """
    action = plan["intent"]["action"]
    if action == "report":
        return []

    root = plan["intent"].get("root", "")
    dispatched: list[dict[str, Any]] = []
    for well in plan["wells"]:
        name = well["well"]
        evidence_paths = sorted(
            {row["path"] for row in plan["evidence"] if row.get("well") == name}
        )
        measurements = sorted({
            row["measurement"] for row in plan["measurements"] if row.get("well") == name
        })
        dispatched.append({
            "well": name,
            "action": action,
            "measurements": measurements,
            "evidence_paths": evidence_paths,
            "root": root,
            "needs_commit": action == "load",
        })
    return dispatched


def _dispatch_summary(plan: dict[str, Any], dispatched: list[dict[str, Any]]) -> str:
    action = plan["intent"]["action"]
    count = len(dispatched)
    if action == "report":
        return (
            f"Reported on {plan['summary']['wells_matched']} well(s). "
            "Nothing was written to the project."
        )
    if action == "stage":
        return f"Staged evidence for {count} well(s). No curves were written."
    return (
        f"Prepared {count} well(s) for load. Each file still needs an explicit "
        "commit before any curve reaches the database."
    )


def _plan_hash(plan: dict[str, Any]) -> str:
    payload = json.dumps(
        {
            "wells": sorted(row["well"] for row in plan.get("wells", [])),
            "measurements": sorted(
                f"{row['well']}::{row['measurement']}" for row in plan.get("measurements", [])
            ),
        },
        sort_keys=True,
    )
    return hashlib.sha256(payload.encode()).hexdigest()[:16]


def new_intent_id(name: str) -> str:
    slug = "".join(
        char if char.isalnum() else "-" for char in str(name or "").lower()
    ).strip("-")
    while "--" in slug:
        slug = slug.replace("--", "-")
    return f"{slug or 'intent'}-{uuid.uuid4().hex[:6]}"


def project_id() -> str | None:
    return get_active_project().get("project_id")
