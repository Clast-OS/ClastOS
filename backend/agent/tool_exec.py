from __future__ import annotations

from workflow import get_manifest, run_store, run_workflow
from workflow.spec import WorkflowSpec

from database.auth_service import get_or_create_user
from database.connection import get_db
from database.connection_project import get_active_project
from database.project_service import get_wells_with_datasets
from services.curve_metadata import get_curves_for_well
from services.scope_oracle import build_universe


def _project_id() -> str:
    return get_active_project().get("project_id") or ""


def _read_only_spec(arguments: dict) -> WorkflowSpec:
    spec = WorkflowSpec.model_validate(arguments.get("spec") or {})
    for node in spec.nodes:
        if node.config.get("writeEnabled", False):
            raise ValueError("Write-enabled workflow runs require approvals and are disabled in this build.")
    return spec


def execute_tool(name: str, arguments: dict) -> dict:
    conn = get_db.get_connection()
    if name == "get_app_context":
        return {"project": get_active_project(), "user": get_or_create_user(conn)}
    if name == "list_wells":
        return {"wells": get_wells_with_datasets(conn)}
    if name == "list_datasets":
        wells = get_wells_with_datasets(conn)
        for well in wells:
            if well["well_id"] == arguments.get("well_id"):
                return {"datasets": well["datasets"]}
        return {"datasets": []}
    if name == "list_curves":
        return {"curves": get_curves_for_well(conn, arguments.get("well_id", ""))}
    if name == "scope_oracle":
        return build_universe(conn, _project_id(), arguments)
    if name == "get_workflow_manifest":
        return {"nodes": get_manifest()}
    if name == "run_workflow":
        spec = _read_only_spec(arguments)
        with get_db.locked_connection() as locked:
            record = run_store.put(run_workflow(locked, spec))
        return record.model_dump(mode="json")
    if name == "get_workflow_run":
        record = run_store.get(arguments.get("run_id", ""))
        return {"run": None, "found": False} if record is None else {"run": record.model_dump(mode="json"), "found": True}
    raise KeyError(name)
