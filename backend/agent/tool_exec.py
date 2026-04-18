from __future__ import annotations

from database.auth_service import get_or_create_user
from database.connection import get_db
from database.connection_project import get_active_project
from database.project_service import get_wells_with_datasets
from services.curve_metadata import get_curves_for_well
from services.scope_oracle import build_universe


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
        return build_universe(conn, get_active_project().get("project_id") or "", arguments)
    raise KeyError(name)
