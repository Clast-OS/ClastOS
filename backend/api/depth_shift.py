"""Depth shift table routes — save reusable anchor sets and apply them."""
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from api.errors import server_error
from database.connection import get_db
from services.depth_shift import (
    apply_shift_table,
    delete_shift_table,
    get_shift_table,
    list_shift_tables,
    save_shift_table,
)

router = APIRouter(prefix="/depth-shift", tags=["depth-shift"])


class SaveShiftTableBody(BaseModel):
    well_id: Optional[str] = None
    name: str
    anchors: list = Field(default_factory=list)


class ApplyShiftBody(BaseModel):
    table_id: str
    target_dataset_id: Optional[str] = None
    target_curve_id: Optional[str] = None
    mode: str = "dataset"  # "dataset" | "curve"
    new_dataset_name: Optional[str] = None
    create_new_dataset: bool = True
    preserve_sampling: bool = True


@router.post("/tables")
def save_table(body: SaveShiftTableBody) -> dict:
    try:
        with get_db.locked_connection() as conn:
            return save_shift_table(conn, body.well_id, body.name, body.anchors)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc


@router.get("/tables")
def list_tables(well_id: Optional[str] = None) -> dict:
    try:
        with get_db.locked_connection() as conn:
            return {"tables": list_shift_tables(conn, well_id)}
    except Exception as exc:
        raise server_error(exc) from exc


@router.get("/tables/{table_id}")
def get_table(table_id: str) -> dict:
    try:
        with get_db.locked_connection() as conn:
            return get_shift_table(conn, table_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc


@router.delete("/tables/{table_id}")
def delete_table(table_id: str) -> dict:
    try:
        with get_db.locked_connection() as conn:
            delete_shift_table(conn, table_id)
            return {"deleted": table_id}
    except Exception as exc:
        raise server_error(exc) from exc


@router.post("/apply")
def apply_table(body: ApplyShiftBody) -> dict:
    try:
        with get_db.locked_connection() as conn:
            if body.mode == "dataset":
                if not body.target_dataset_id:
                    raise ValueError("target_dataset_id is required for dataset mode.")
                return apply_shift_table(conn, body.table_id, body.target_dataset_id, "dataset",
                                        new_dataset_name=body.new_dataset_name,
                                        create_new_dataset=body.create_new_dataset,
                                        preserve_sampling=body.preserve_sampling)
            else:
                if not body.target_curve_id:
                    raise ValueError("target_curve_id is required for curve mode.")
                return apply_shift_table(conn, body.table_id, body.target_dataset_id or "", "curve",
                                        target_curve_id=body.target_curve_id,
                                        create_new_dataset=body.create_new_dataset,
                                        preserve_sampling=body.preserve_sampling)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise server_error(exc) from exc
