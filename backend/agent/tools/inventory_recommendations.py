from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from database.connection_project import get_active_project
from services.inventory_recommendations import build_load_plan, get_manifest, persist_manifest

from ._common import conn, tool


class BuildLoadPlanInput(BaseModel):
    query: str = ""
    asset_kind: str = ""
    domain: str = ""
    measurement: str = ""
    limit: int = Field(default=50, ge=1, le=200)
    save_manifest: bool = True


class GetManifestInput(BaseModel):
    manifest_id: str


def _data(params):
    return params.model_dump() if hasattr(params, "model_dump") else params


async def build_load_plan_tool(_ctx: RunContext[AgentDeps], params: BuildLoadPlanInput) -> dict:
    data = _data(params)
    plan = build_load_plan(conn(), query=data.get("query", ""),
                           asset_kind=data.get("asset_kind", ""), domain=data.get("domain", ""),
                           measurement=data.get("measurement", ""), limit=data.get("limit", 50))
    if not data.get("save_manifest", True):
        return plan
    project = get_active_project()
    source_id = plan["source_ids"][0] if len(plan["source_ids"]) == 1 else None
    return persist_manifest(conn(), plan, project_id=project.get("project_id"), source_id=source_id)


async def get_load_manifest_tool(_ctx: RunContext[AgentDeps], params: GetManifestInput) -> dict:
    data = _data(params)
    manifest = get_manifest(conn(), data["manifest_id"])
    if not manifest:
        raise ModelRetry("Inventory manifest was not found in the active project.")
    return manifest


def get_inventory_recommendation_tools() -> list:
    return [
        tool(build_load_plan_tool, name="build_inventory_load_plan", kind="operator"),
        tool(get_load_manifest_tool, name="get_inventory_manifest"),
    ]
