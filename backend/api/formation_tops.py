"""Formation tops API - thin routes only (max 20 lines per route)."""

from typing import Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from database.connection import get_active_project, get_db
from services import formation_tops_service


router = APIRouter(tags=["formation-tops"])


class ImportFormationTopsRequest(BaseModel):
    well_id: str
    csv_content: str
    formation_column: Optional[str] = None  # CSV column name for formation
    depth_column: Optional[str] = None  # CSV column name for depth
    well_name: Optional[str] = None  # Used when CSV has no well_name column


def _get_project_id():
    active = get_active_project()
    if not active.get("project_id"):
        raise HTTPException(status_code=400, detail="No project open")
    return active["project_id"]


def _get_interpreter_id():
    active = get_active_project()
    return active.get("user_id", "unknown")


@router.post("/formation-tops/import")
def import_formation_tops(req: ImportFormationTopsRequest) -> dict:
    project_id = _get_project_id()
    
    # Build column mapping from individual parameters
    column_mapping = None
    if req.formation_column or req.depth_column:
        column_mapping = {}
        if req.formation_column:
            column_mapping['formation_name'] = req.formation_column
        if req.depth_column:
            column_mapping['top_depth'] = req.depth_column
    
    with get_db.locked_connection():
        parse_result = formation_tops_service.parse_and_validate(
            project_id, req.csv_content, column_mapping, req.well_name
        )
        if isinstance(parse_result, tuple):
            records, errors = parse_result
        else:
            records, errors = [], [str(parse_result)]
        if errors and not records:
            return {"imported": 0, "errors": errors}
        result = formation_tops_service.import_formation_tops(
            project_id, req.well_id, records, _get_interpreter_id()
        )
        result["errors"].extend(errors)
        return result


@router.get("/formation-tops/{well_id}")
def get_formation_tops(well_id: str) -> list[dict]:
    project_id = _get_project_id()
    with get_db.locked_connection():
        return formation_tops_service.get_formation_tops_for_well(project_id, well_id)


@router.get("/formation-tops")
def get_all_formations() -> list[dict]:
    project_id = _get_project_id()
    with get_db.locked_connection():
        return formation_tops_service.get_all_formations_for_project(project_id)


@router.delete("/formation-tops/{top_id}")
def delete_formation_top(top_id: str) -> dict:
    project_id = _get_project_id()
    with get_db.locked_connection():
        deleted = formation_tops_service.delete_formation_top(project_id, top_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Top not found")
        return {"deleted": True}
