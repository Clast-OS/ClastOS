"""Ontology read tools: objects, search, and links for the agent.

Same DuckDB tables as the inventory tools, addressed as ontology
concepts so the model reasons over wells, datasets, curves, and their
links instead of raw rows. Read-only; mutations stay on Action Types.
"""
from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import RunContext

from agent.deps import AgentDeps
from ontology import get_object, list_links, search_objects

from ._common import active_project, conn, tool


class ObjectRefInput(BaseModel):
    object_type: str = Field(description="well, dataset, curve, formation_top, zone_dataset, vault_file, workflow, or project")
    object_id: str = Field(description="UUID of the object")


class SearchInput(BaseModel):
    object_type: str = "well"
    query: str = ""
    limit: int = 20


class LinksInput(BaseModel):
    object_type: str = Field(description="well, dataset, or curve")
    object_id: str = Field(description="UUID of the object")


def _project_id() -> str:
    return str(active_project().get("project_id"))


def _as_dict(params: object) -> dict:
    if hasattr(params, "model_dump"):
        return params.model_dump()  # type: ignore[no-any-return]
    return dict(params)  # type: ignore[arg-type]


async def get_ontology_object(_ctx: RunContext[AgentDeps], params: ObjectRefInput) -> dict:
    """Fetch one ontology object (well, dataset, curve, top, zone, file, workflow) by type and id."""
    args = _as_dict(params)
    found = get_object(conn(), _project_id(), str(args["object_type"]), str(args["object_id"]))
    if found is None:
        return {"object": None, "message": "Object not found in this project."}
    return {"object": found}


async def search_ontology_objects(_ctx: RunContext[AgentDeps], params: SearchInput) -> dict:
    """Search ontology objects by label inside the active project."""
    args = _as_dict(params)
    return {
        "objects": search_objects(
            conn(),
            _project_id(),
            str(args.get("object_type", "well")),
            str(args.get("query", "")),
            int(args.get("limit", 20)),
        )
    }


async def list_ontology_links(_ctx: RunContext[AgentDeps], params: LinksInput) -> dict:
    """List outbound links (well-has-dataset, dataset-has-curve, lineage, tops, zones) for one object."""
    args = _as_dict(params)
    return {
        "links": list_links(conn(), _project_id(), str(args["object_type"]), str(args["object_id"]))
    }


def get_ontology_tools() -> list:
    return [
        tool(get_ontology_object, name="get_ontology_object"),
        tool(search_ontology_objects, name="search_ontology_objects"),
        tool(list_ontology_links, name="list_ontology_links"),
    ]
