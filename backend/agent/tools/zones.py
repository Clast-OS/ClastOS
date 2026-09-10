from pydantic_ai import RunContext

from agent.deps import AgentDeps
from services.zones import apply_ops, create_dataset, delete_dataset, get_dataset, get_journal, list_datasets, patch_dataset, undo_last

from .context_guard import require
from .contextual_inputs import ActiveDatasetInput, ActiveUndoZoneEditInput, ActiveZoneCreateInput, ActiveZoneEditInput, ActiveZonePatchInput
from ._common import audit, conn, name_error, tool
from .schemas import DatasetIdInput, JournalInput, WellIdInput
from .well_refs import resolve_well_ref
from .zone_create_result import build_zone_create_result


async def list_zone_datasets(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    return {"zone_datasets": list_datasets(conn(), params.well_id)}


async def get_zone_dataset(_ctx: RunContext[AgentDeps], params: DatasetIdInput) -> dict:
    return get_dataset(conn(), params.dataset_id)


async def get_zone_journal(_ctx: RunContext[AgentDeps], params: JournalInput) -> dict:
    return {"journal": get_journal(conn(), params.dataset_id, params.limit, params.offset)}


async def create_zone_dataset(_ctx: RunContext[AgentDeps], params: ActiveZoneCreateInput) -> dict:
    if error := name_error(params.name):
        return {"status": "error", "message": error}
    connection = conn()
    well_id, well_name = resolve_well_ref(connection, params.well_id)
    result = create_dataset(connection, well_id, params.name.strip(), params.kind, params.envelope_top_md, params.envelope_base_md, params.description)
    audit(conn(), "create", "zone_dataset", str(result.get("id", "")), params.name, f"Agent created zone dataset '{params.name}' for well {well_id}")
    return build_zone_create_result(_ctx, connection, result, well_id, well_name)


async def patch_zone_dataset(_ctx: RunContext[AgentDeps], params: ActiveZonePatchInput) -> dict:
    kwargs = {key: value for key, value in params.model_dump().items() if key != "dataset_id" and value is not None}
    result = patch_dataset(conn(), params.dataset_id, **kwargs)
    audit(conn(), "update", "zone_dataset", params.dataset_id, kwargs.get("name", ""), f"Agent patched zone dataset {params.dataset_id}")
    return {"status": "success", **result}


async def delete_zone_dataset(_ctx: RunContext[AgentDeps], params: ActiveDatasetInput) -> dict:
    delete_dataset(conn(), params.dataset_id)
    audit(conn(), "delete", "zone_dataset", params.dataset_id, "", f"Agent deleted zone dataset {params.dataset_id}")
    return {"status": "success", "dataset_id": params.dataset_id}


async def edit_zones(_ctx: RunContext[AgentDeps], params: ActiveZoneEditInput) -> dict:
    result = apply_ops(conn(), params.dataset_id, params.ops, params.base_seq, params.actor)
    audit(conn(), "edit", "zone_dataset", params.dataset_id, "", f"Agent applied {len(params.ops)} zone ops to dataset {params.dataset_id}")
    return result


async def undo_zone_edit(_ctx: RunContext[AgentDeps], params: ActiveUndoZoneEditInput) -> dict:
    result = undo_last(conn(), params.dataset_id, params.actor)
    audit(conn(), "undo", "zone_dataset", params.dataset_id, "", f"Agent undid last zone edit in dataset {params.dataset_id}")
    return result


def get_zone_tools() -> list:
    return [
        tool(list_zone_datasets), tool(get_zone_dataset), tool(get_zone_journal),
        tool(create_zone_dataset, kind="write", requires_approval=True, required_context=[require("active well", "param:well_id", "ctx:active_hierarchy.well_id")]),
        tool(patch_zone_dataset, kind="write", requires_approval=True, required_context=[require("active zone dataset", "param:dataset_id", "ctx:active_hierarchy.dataset_id")]),
        tool(delete_zone_dataset, kind="destructive", requires_approval=True, required_context=[require("active zone dataset", "param:dataset_id", "ctx:active_hierarchy.dataset_id")]),
        tool(edit_zones, kind="write", requires_approval=True, required_context=[require("active zone dataset", "param:dataset_id", "ctx:active_hierarchy.dataset_id")]),
        tool(undo_zone_edit, kind="write", requires_approval=True, required_context=[require("active zone dataset", "param:dataset_id", "ctx:active_hierarchy.dataset_id")]),
    ]
