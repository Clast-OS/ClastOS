from pydantic_ai import RunContext

from agent.deps import AgentDeps
from database.project_entities import hard_delete_curve, hard_delete_dataset, soft_delete_well

from ._common import audit, conn, name_error, tool
from .schemas import CurveIdInput, DatasetIdInput, RenameCurveInput, RenameDatasetInput, RenameWellInput, RenameZoneDatasetInput, UpdateCurveMeasurementInput, WellIdInput


def _rename(table: str, id_field: str, name_field: str, item_id: str, new_name: str) -> dict:
    row = conn().execute(f"SELECT {name_field} FROM {table} WHERE {id_field} = ?", [item_id]).fetchone()
    if row is None:
        return {"status": "error", "message": f"{table[:-1].replace('_', ' ').title()} not found"}
    old_name = row[0]
    conn().execute(f"UPDATE {table} SET {name_field} = ? WHERE {id_field} = ?", [new_name, item_id])
    return {"status": "success", "old_name": old_name, "new_name": new_name}


async def delete_well(_ctx: RunContext[AgentDeps], params: WellIdInput) -> dict:
    row = conn().execute("SELECT well_name FROM wells WHERE well_id = ?", [params.well_id]).fetchone()
    if row is None:
        return {"status": "error", "message": "Well not found"}
    soft_delete_well(conn(), params.well_id)
    audit(conn(), "delete", "well", params.well_id, row[0], f"Agent deleted well '{row[0]}'")
    return {"status": "success", "well_id": params.well_id, "well_name": row[0]}


async def delete_dataset(_ctx: RunContext[AgentDeps], params: DatasetIdInput) -> dict:
    row = conn().execute("SELECT dataset_name FROM datasets WHERE dataset_id = ?", [params.dataset_id]).fetchone()
    if row is None:
        return {"status": "error", "message": "Dataset not found"}
    hard_delete_dataset(conn(), params.dataset_id)
    audit(conn(), "delete", "dataset", params.dataset_id, row[0], f"Agent deleted dataset '{row[0]}'")
    return {"status": "success", "dataset_id": params.dataset_id, "dataset_name": row[0]}


async def delete_curve(_ctx: RunContext[AgentDeps], params: CurveIdInput) -> dict:
    row = conn().execute("SELECT curve_name FROM curves WHERE curve_id = ?", [params.curve_id]).fetchone()
    if row is None:
        return {"status": "error", "message": "Curve not found"}
    hard_delete_curve(conn(), params.curve_id)
    audit(conn(), "delete", "curve", params.curve_id, row[0], f"Agent deleted curve '{row[0]}'")
    return {"status": "success", "curve_id": params.curve_id, "curve_name": row[0]}


async def rename_well(_ctx: RunContext[AgentDeps], params: RenameWellInput) -> dict:
    if error := name_error(params.new_name):
        return {"status": "error", "message": error}
    result = _rename("wells", "well_id", "well_name", params.well_id, params.new_name.strip())
    if result["status"] == "success":
        audit(conn(), "rename", "well", params.well_id, result["new_name"], f"Renamed well '{result['old_name']}' -> '{result['new_name']}'", result["old_name"], result["new_name"])
    return {"well_id": params.well_id, **result}


async def rename_dataset(_ctx: RunContext[AgentDeps], params: RenameDatasetInput) -> dict:
    if error := name_error(params.new_name):
        return {"status": "error", "message": error}
    result = _rename("datasets", "dataset_id", "dataset_name", params.dataset_id, params.new_name.strip())
    if result["status"] == "success":
        audit(conn(), "rename", "dataset", params.dataset_id, result["new_name"], f"Renamed dataset '{result['old_name']}' -> '{result['new_name']}'", result["old_name"], result["new_name"])
    return {"dataset_id": params.dataset_id, **result}


async def rename_curve(_ctx: RunContext[AgentDeps], params: RenameCurveInput) -> dict:
    if error := name_error(params.new_name):
        return {"status": "error", "message": error}
    row = conn().execute("SELECT curve_name FROM curves WHERE curve_id = ?", [params.curve_id]).fetchone()
    if row is None:
        return {"status": "error", "message": "Curve not found"}
    conn().execute("UPDATE curves SET curve_name = ?, curve_name_original = ? WHERE curve_id = ?", [params.new_name.strip(), params.new_name.strip(), params.curve_id])
    audit(conn(), "rename", "curve", params.curve_id, params.new_name.strip(), f"Renamed curve '{row[0]}' -> '{params.new_name.strip()}'", row[0], params.new_name.strip())
    return {"status": "success", "curve_id": params.curve_id, "old_name": row[0], "new_name": params.new_name.strip()}


async def rename_zone_dataset(_ctx: RunContext[AgentDeps], params: RenameZoneDatasetInput) -> dict:
    if error := name_error(params.new_name):
        return {"status": "error", "message": error}
    result = _rename("zone_datasets", "id", "name", params.dataset_id, params.new_name.strip())
    if result["status"] == "success":
        audit(conn(), "rename", "zone_dataset", params.dataset_id, result["new_name"], f"Renamed zone dataset '{result['old_name']}' -> '{result['new_name']}'", result["old_name"], result["new_name"])
    return {"dataset_id": params.dataset_id, **result}


async def update_curve_measurement(_ctx: RunContext[AgentDeps], params: UpdateCurveMeasurementInput) -> dict:
    row = conn().execute("SELECT curve_name, measurement FROM curves WHERE curve_id = ?", [params.curve_id]).fetchone()
    if row is None:
        return {"status": "error", "message": "Curve not found"}
    conn().execute("SET enable_foreign_keys = false")
    try:
        if params.measurement is None:
            conn().execute("UPDATE curves SET measurement = NULL, measurement_source = NULL WHERE curve_id = ?", [params.curve_id])
        else:
            conn().execute("UPDATE curves SET measurement = ?, measurement_source = 'user' WHERE curve_id = ?", [params.measurement, params.curve_id])
    finally:
        conn().execute("SET enable_foreign_keys = true")
    audit(conn(), "update", "curve", params.curve_id, row[0], f"Agent updated measurement '{row[1]}' -> '{params.measurement}'", row[1], params.measurement)
    return {"status": "success", "curve_id": params.curve_id, "old_measurement": row[1], "new_measurement": params.measurement}


def get_metadata_tools() -> list:
    return [
        tool(delete_well, kind="destructive", requires_approval=True),
        tool(delete_dataset, kind="destructive", requires_approval=True),
        tool(delete_curve, kind="destructive", requires_approval=True),
        tool(rename_well, kind="write", requires_approval=True),
        tool(rename_dataset, kind="write", requires_approval=True),
        tool(rename_curve, kind="write", requires_approval=True),
        tool(rename_zone_dataset, kind="write", requires_approval=True),
        tool(update_curve_measurement, kind="write", requires_approval=True),
    ]
