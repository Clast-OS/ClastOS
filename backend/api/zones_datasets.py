"""Zone datasets CRUD routes."""
from fastapi import APIRouter, HTTPException, Query
from database.connection import get_db
from services.zones import (
    audit_zone,
    create_dataset, list_datasets, get_dataset, patch_dataset, delete_dataset,
    ZoneOpError,
)
from api.zones_models import CreateDatasetBody, PatchDatasetBody

router = APIRouter(prefix="/zones/datasets", tags=["zones"])


def _conn():
    return get_db.get_connection()


@router.post("")
def create(body: CreateDatasetBody):
    try:
        created = create_dataset(_conn(), body.well_id, body.name, body.kind,
                                 body.envelope_top_md, body.envelope_base_md,
                                 body.description)
        audit_zone(_conn(), "create", str(created.get("id", "")),
                   str(body.name), f"Created zone dataset '{body.name}'")
        return created
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("")
def list_all(well_id: str = Query(...)):
    try:
        return list_datasets(_conn(), well_id)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.get("/{dataset_id}")
def get_one(dataset_id: str):
    try:
        return get_dataset(_conn(), dataset_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.patch("/{dataset_id}")
def patch(dataset_id: str, body: PatchDatasetBody):
    try:
        patched = patch_dataset(_conn(), dataset_id, **body.model_dump(exclude_none=True))
        audit_zone(_conn(), "rename", dataset_id, str(patched.get("name", "")),
                   f"Patched zone dataset {dataset_id}")
        return patched
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/{dataset_id}", status_code=204)
def delete(dataset_id: str):
    try:
        delete_dataset(_conn(), dataset_id)
        audit_zone(_conn(), "delete", dataset_id, description=f"Deleted zone dataset {dataset_id}")
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
