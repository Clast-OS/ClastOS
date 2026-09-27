"""Agent tools for inventory intents.

An intent is the scope the user declared in the Inventory tab. These tools let
the agent read that scope and act on it, without ever re-deriving what the
user asked for from a chat message.

`execute_intent` is the only writer and is approval-gated, matching
ProductBible D-022 and D-155: nothing reaches the project database because an
intent said so.
"""
from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.intents import (
    activate_intent,
    active_intent_summary,
    execute_intent,
    intent_summaries,
    preview_intent,
)

from ._common import conn, tool


class IntentIdInput(BaseModel):
    intent_id: str = Field(description="Id of a saved inventory intent, from list_intents.")


class PreviewIntentInput(BaseModel):
    intent_id: str = ""
    source_id: str | None = Field(
        default=None, description="Optional inventory source to scope the plan to."
    )


class ActivateIntentInput(BaseModel):
    intent_id: str | None = Field(
        default=None, description="Intent to make active, or null to clear the active intent."
    )


async def list_intents_tool(_ctx: RunContext[AgentDeps]) -> dict:
    """List the inventory intents the user saved, with what each one looks for."""
    return {
        "intents": intent_summaries(),
        "active": active_intent_summary(),
    }


async def get_intent_tool(_ctx: RunContext[AgentDeps], params: IntentIdInput) -> dict:
    data = params.model_dump() if hasattr(params, "model_dump") else params
    from services.intents import get_intent

    row = get_intent(data["intent_id"])
    if row is None:
        raise ModelRetry("That inventory intent was not found. Call list_intents first.")
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "scope": row["scope"],
        "path": row["path"],
        "spec": row["spec"].model_dump(mode="json"),
    }


async def get_active_intent_tool(_ctx: RunContext[AgentDeps]) -> dict:
    """The inventory intent currently active for this project, if any.

    Call this before any archive inventory or load work when the user has not
    said what they want in the message itself.
    """
    return {"active": active_intent_summary()}


async def preview_intent_tool(_ctx: RunContext[AgentDeps], params: PreviewIntentInput) -> dict:
    """Compile an intent into a read-only plan: wells matched, gaps, exclusions."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    intent_id = data.get("intent_id") or ""
    if not intent_id:
        active = active_intent_summary()
        if not active:
            raise ModelRetry(
                "No inventory intent is active. Ask the user to pick one in the "
                "Inventory tab, or name what they want to look for."
            )
        intent_id = active["id"]
    return preview_intent(conn(), intent_id, source_id=data.get("source_id"))


async def activate_intent_tool(_ctx: RunContext[AgentDeps], params: ActivateIntentInput) -> dict:
    data = params.model_dump() if hasattr(params, "model_dump") else params
    try:
        return activate_intent(data.get("intent_id"))
    except ValueError as exc:
        raise ModelRetry(str(exc)) from exc


async def execute_intent_tool(_ctx: RunContext[AgentDeps], params: IntentIdInput) -> dict:
    """Run a compiled intent. Writes nothing to curves without a separate commit."""
    data = params.model_dump() if hasattr(params, "model_dump") else params
    return execute_intent(conn(), data["intent_id"])


def get_intent_tools() -> list:
    return [
        tool(list_intents_tool, name="list_intents"),
        tool(get_intent_tool, name="get_intent"),
        tool(get_active_intent_tool, name="get_active_intent"),
        tool(preview_intent_tool, name="preview_inventory_intent", kind="operator"),
        tool(activate_intent_tool, name="activate_inventory_intent", kind="operator"),
        tool(execute_intent_tool, name="execute_inventory_intent", kind="operator",
             requires_approval=True),
    ]
