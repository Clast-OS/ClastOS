from pydantic_ai import RunContext

from agent.deps import AgentDeps
from services.zones import apply_ops, create_dataset, delete_dataset, get_dataset, get_journal, list_datasets, patch_dataset, undo_last

from ._common import audit, conn, name_error, tool
from .schemas import DatasetIdInput, JournalInput, UndoZoneEditInput, WellIdInput, ZoneCreateInput, ZoneEditInput, ZonePatchInput


async def list_zone_datasets(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    return {"zone_datasets": list_datasets(conn(), params.well_id)}


async def get_zone_dataset(_ctx: RunContext[AgentDeps], params: DatasetIdInput) -> dict:
    return get_dataset(conn(), params.dataset_id)


async def get_zone_journal(_ctx: RunContext[AgentDeps], params: JournalInput) -> dict:
    return {"journal": get_journal(conn(), params.dataset_id, params.limit, params.offset)}


async def create_zone_dataset(_ctx: RunContext[AgentDeps], params: ZoneCreateInput) -> dict:
    if error := name_error(params.name):
        return {"status": "error", "message": error}
    result = create_dataset(conn(), params.well_id, params.name.strip(), params.kind, params.envelope_top_md, params.envelope_base_md, params.description)
    audit(conn(), "create", "zone_dataset", str(result.get("id", "")), params.name, f"Agent created zone dataset '{params.name}' for well {params.well_id}")
    return {"status": "success", **result}


async def patch_zone_dataset(_ctx: RunContext[AgentDeps], params: ZonePatchInput) -> dict:
    kwargs = {key: value for key, value in params.model_dump().items() if key != "dataset_id" and value is not None}
    result = patch_dataset(conn(), params.dataset_id, **kwargs)
    audit(conn(), "update", "zone_dataset", params.dataset_id, kwargs.get("name", ""), f"Agent patched zone dataset {params.dataset_id}")
    return {"status": "success", **result}


async def delete_zone_dataset(_ctx: RunContext[AgentDeps], params: DatasetIdInput) -> dict:
    delete_dataset(conn(), params.dataset_id)
    audit(conn(), "delete", "zone_dataset", params.dataset_id, "", f"Agent deleted zone dataset {params.dataset_id}")
    return {"status": "success", "dataset_id": params.dataset_id}


async def edit_zones(_ctx: RunContext[AgentDeps], params: ZoneEditInput) -> dict:
    result = apply_ops(conn(), params.dataset_id, params.ops, params.base_seq, params.actor)
    audit(conn(), "edit", "zone_dataset", params.dataset_id, "", f"Agent applied {len(params.ops)} zone ops to dataset {params.dataset_id}")
    return result


async def undo_zone_edit(_ctx: RunContext[AgentDeps], params: UndoZoneEditInput) -> dict:
    result = undo_last(conn(), params.dataset_id, params.actor)
    audit(conn(), "undo", "zone_dataset", params.dataset_id, "", f"Agent undid last zone edit in dataset {params.dataset_id}")
    return result


def get_zone_tools() -> list:
    return [
        tool(list_zone_datasets), tool(get_zone_dataset), tool(get_zone_journal),
        tool(create_zone_dataset, kind="write", requires_approval=True),
        tool(patch_zone_dataset, kind="write", requires_approval=True),
        tool(delete_zone_dataset, kind="destructive", requires_approval=True),
        tool(edit_zones, kind="write", requires_approval=True),
        tool(undo_zone_edit, kind="write", requires_approval=True),
    ]
