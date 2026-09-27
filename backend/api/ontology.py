"""Ontology read API. Thin glue over ontology.service."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from api.errors import server_error
from database.connection import get_db
from database.connection_project import get_active_project
from ontology.service import describe, get_object, list_links, search_objects

router = APIRouter(prefix="/ontology", tags=["ontology"])


def _project_id() -> str:
    project_id = get_active_project().get("project_id")
    if not project_id:
        raise HTTPException(status_code=400, detail="No active project is open.")
    return str(project_id)


@router.get("/types")
def get_types() -> dict[str, object]:
    return describe()  # type: ignore[return-value]


@router.get("/search")
def get_search(object_type: str = "well", query: str = "", limit: int = 20) -> dict[str, object]:
    try:
        project_id = _project_id()
        with get_db.locked_connection() as conn:
            objects = search_objects(conn, project_id, object_type, query, limit)
        return {"project_id": project_id, "objects": objects}
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc


@router.get("/objects/{object_type}/{object_id}")
def get_one(object_type: str, object_id: str) -> dict[str, object]:
    try:
        project_id = _project_id()
        with get_db.locked_connection() as conn:
            found = get_object(conn, project_id, object_type, object_id)
        if not found:
            raise HTTPException(status_code=404, detail="Object not found in this project.")
        return {"project_id": project_id, "object": found}
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc


@router.get("/links")
def get_links(object_type: str, object_id: str) -> dict[str, object]:
    try:
        project_id = _project_id()
        with get_db.locked_connection() as conn:
            found_links = list_links(conn, project_id, object_type, object_id)
        return {"project_id": project_id, "links": found_links}
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc
