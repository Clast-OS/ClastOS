from __future__ import annotations

from pydantic import BaseModel, Field
from pydantic_ai import RunContext
from pydantic_ai.exceptions import ModelRetry

from agent.deps import AgentDeps
from services.document_probe import probe_document
from services.inventory_catalog import get_asset, persist_probe, search_assets
from services.semantic_catalog import persist_table_semantics, resolve_semantic
from services.tabular_probe import probe_table

from ._common import conn, tool


class SearchInventoryInput(BaseModel):
    query: str = ""
    asset_kind: str = ""
    measurement: str = ""
    domain: str = ""
    limit: int = Field(default=50, ge=1, le=200)


class ProbeTableInput(BaseModel):
    root: str
    relative_path: str


class ProbeDocumentInput(BaseModel):
    root: str
    relative_path: str
    max_pages: int = Field(default=5, ge=1, le=20)



class StageDocumentsInput(BaseModel):
    root: str
    relative_paths: list[str] = Field(default_factory=list, max_length=25)
    max_pages: int = Field(default=5, ge=1, le=20)

class ResolveSemanticInput(BaseModel):
    source_name: str
    dataset_type: str = ""
    lab_vendor: str = ""


class InspectAssetInput(BaseModel):
    asset_id: str


def _asset_for_path(connection, root: str, relative_path: str) -> dict:
    rows = search_assets(connection, query=relative_path, limit=200)
    for row in rows:
        if row["root"] == root and row["path"] == relative_path:
            return row
    raise ValueError("Asset is not present in the active project inventory; run reconnaissance first.")


def _run_probe(connection, root: str, relative_path: str, probe):
    asset = _asset_for_path(connection, root, relative_path)
    persist_probe(connection, asset["asset_id"], probe)
    semantics = persist_table_semantics(connection, asset["asset_id"], probe.get("tables", []))
    return {"asset": get_asset(connection, asset["asset_id"]), "probe": probe,
            "semantics": semantics}


def _data(params):
    return params.model_dump() if hasattr(params, "model_dump") else params


async def search_inventory_tool(_ctx: RunContext[AgentDeps], params: SearchInventoryInput) -> dict:
    return {"assets": search_assets(conn(), **_data(params))}


async def inspect_asset_tool(_ctx: RunContext[AgentDeps], params: InspectAssetInput) -> dict:
    asset = get_asset(conn(), _data(params)["asset_id"])
    if not asset:
        raise ModelRetry("Inventory asset was not found in the active project.")
    return {"asset": asset}


async def resolve_semantic_tool(_ctx: RunContext[AgentDeps], params: ResolveSemanticInput) -> dict:
    data = _data(params)
    return resolve_semantic(conn(), data["source_name"],
                            dataset_type=data.get("dataset_type") or None,
                            lab_vendor=data.get("lab_vendor") or None)


async def probe_table_tool(_ctx: RunContext[AgentDeps], params: ProbeTableInput) -> dict:
    data = _data(params)
    try:
        return _run_probe(conn(), data["root"], data["relative_path"],
                          probe_table(data["root"], data["relative_path"]))
    except (ValueError, RuntimeError) as exc:
        raise ModelRetry(str(exc)) from exc


async def probe_document_tool(_ctx: RunContext[AgentDeps], params: ProbeDocumentInput) -> dict:
    data = _data(params)
    try:
        probe = probe_document(data["root"], data["relative_path"], max_pages=data["max_pages"])
        return _run_probe(conn(), data["root"], data["relative_path"], probe)
    except (ValueError, RuntimeError) as exc:
        raise ModelRetry(str(exc)) from exc


async def stage_documents_tool(_ctx: RunContext[AgentDeps], params: StageDocumentsInput) -> dict:
    data = _data(params)
    connection = conn()
    staged, errors = [], []
    for relative_path in data.get("relative_paths", [])[:25]:
        try:
            probe = probe_document(data["root"], relative_path, max_pages=data.get("max_pages", 5))
            staged.append(_run_probe(connection, data["root"], relative_path, probe))
        except (ValueError, RuntimeError) as exc:
            errors.append({"path": relative_path, "error": str(exc)})
    return {"staged": staged, "errors": errors, "count": len(staged)}


def get_inventory_probe_tools() -> list:
    return [
        tool(search_inventory_tool, name="search_inventory"),
        tool(inspect_asset_tool, name="inspect_inventory_asset"),
        tool(resolve_semantic_tool, name="resolve_inventory_semantics"),
        tool(stage_documents_tool, name="stage_document_evidence", kind="operator"),
        tool(probe_table_tool, name="probe_table", kind="operator"),
        tool(probe_document_tool, name="probe_document", kind="operator"),
    ]
