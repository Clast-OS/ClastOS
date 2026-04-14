"""Layer 5 — project inventory + PWLS browse endpoints.

These endpoints back the ImportWizard preview panel and the "browse all
PWLS" dropdown. They are read-only projections over the Layer 0 catalog
and Layer 1 discrete-data tables — no writes happen here.

Endpoints:
- GET  /project/inventory            flat counts for every entity type
- POST /project/inventory/preview    filtered counts (for ImportWizard preview)
- GET  /pwls/browse?parent=...       PWLS property tree navigation
"""
from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from database.connection import get_db
from services.measurement_resolver import resolve_columns, learn_alias

router = APIRouter(tags=["inventory"])


def _db(fn, *a, **kw):
    with get_db.locked_connection() as _:
        return fn(get_db.get_connection(), *a, **kw)


def _count(conn, sql: str, params: Optional[list] = None) -> int:
    try:
        row = conn.execute(sql, params or []).fetchone()
        return int(row[0]) if row and row[0] is not None else 0
    except Exception:
        return 0


# ---------------------------------------------------------------- inventory


@router.get("/project/inventory")
def get_project_inventory() -> Dict[str, Any]:
    """Flat counts for every top-level entity in the active project."""

    def fetch(conn) -> Dict[str, Any]:
        return {
            "wells": _count(conn, "SELECT COUNT(*) FROM wells"),
            "datasets": _count(conn, "SELECT COUNT(*) FROM datasets"),
            "curves": _count(conn, "SELECT COUNT(*) FROM curves"),
            "curves_with_measurement": _count(
                conn,
                "SELECT COUNT(*) FROM curves WHERE measurement IS NOT NULL",
            ),
            "rca_rows": _count(conn, "SELECT COUNT(*) FROM rca_basic_properties"),
            "scal_relperm_rows": _count(
                conn, "SELECT COUNT(*) FROM scal_relative_permeability"
            ),
            "scal_curve_rows": _count(conn, "SELECT COUNT(*) FROM scal_curve_data"),
            "formation_tops": _count(conn, "SELECT COUNT(*) FROM formation_tops"),
            "fields": _count(conn, "SELECT COUNT(*) FROM fields"),
            "pwls_properties": _count(conn, "SELECT COUNT(*) FROM pwls_properties"),
            "measurement_pwls_map": _count(
                conn, "SELECT COUNT(*) FROM measurement_pwls_map"
            ),
            "lab_column_aliases": _count(
                conn, "SELECT COUNT(*) FROM lab_column_aliases"
            ),
        }

    try:
        return _db(fetch)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


class InventoryPreviewRequest(BaseModel):
    """ImportWizard preview filter — all fields optional."""

    well_ids: Optional[List[str]] = None
    field_ids: Optional[List[str]] = None
    dataset_ids: Optional[List[str]] = None
    measurements: Optional[List[str]] = None


@router.post("/project/inventory/preview")
def preview_project_inventory(req: InventoryPreviewRequest) -> Dict[str, Any]:
    """Filtered counts used by the ImportWizard preview panel."""

    def fetch(conn) -> Dict[str, Any]:
        well_where = ""
        params: list = []
        if req.well_ids:
            well_where = f" WHERE well_id IN ({','.join(['?'] * len(req.well_ids))})"
            params.extend(req.well_ids)

        wells = _count(conn, f"SELECT COUNT(*) FROM wells{well_where}", params)
        datasets = _count(
            conn,
            f"SELECT COUNT(*) FROM datasets{(' WHERE ' + 'well_id IN (' + ','.join(['?'] * len(req.well_ids)) + ')') if req.well_ids else ''}",
            list(req.well_ids) if req.well_ids else [],
        )

        curve_filters: list[str] = []
        curve_params: list = []
        if req.well_ids:
            curve_filters.append(
                "dataset_id IN (SELECT dataset_id FROM datasets WHERE well_id IN ("
                + ",".join(["?"] * len(req.well_ids))
                + "))"
            )
            curve_params.extend(req.well_ids)
        if req.dataset_ids:
            curve_filters.append(
                "dataset_id IN (" + ",".join(["?"] * len(req.dataset_ids)) + ")"
            )
            curve_params.extend(req.dataset_ids)
        if req.measurements:
            curve_filters.append(
                "measurement IN (" + ",".join(["?"] * len(req.measurements)) + ")"
            )
            curve_params.extend(req.measurements)
        curve_where = f" WHERE {' AND '.join(curve_filters)}" if curve_filters else ""
        curves = _count(
            conn, f"SELECT COUNT(*) FROM curves{curve_where}", curve_params
        )

        return {
            "wells": wells,
            "datasets": datasets,
            "curves": curves,
            "filters_applied": req.model_dump(exclude_none=True),
        }

    try:
        return _db(fetch)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# ----------------------------------------------------------------- resolver


class ResolveColumnsRequest(BaseModel):
    columns: List[str]
    dataset_type: Optional[str] = None
    lab_vendor: Optional[str] = None


@router.post("/resolve/columns")
def post_resolve_columns(req: ResolveColumnsRequest) -> Dict[str, Any]:
    """Run the 5-step measurement resolver cascade for a header row."""

    def fetch(conn) -> Dict[str, Any]:
        results = resolve_columns(
            conn,
            req.columns,
            dataset_type=req.dataset_type,
            lab_vendor=req.lab_vendor,
        )
        return {
            "dataset_type": req.dataset_type,
            "lab_vendor": req.lab_vendor,
            "results": results,
        }

    try:
        return _db(fetch)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


class LearnAliasRequest(BaseModel):
    raw_name: str
    measurement: str
    dataset_type: Optional[str] = None
    lab_vendor: Optional[str] = None
    added_by: Optional[str] = None


@router.post("/resolve/learn")
def post_learn_alias(req: LearnAliasRequest) -> Dict[str, Any]:
    """Persist a user correction so subsequent imports hit step 1."""

    def fetch(conn) -> Dict[str, Any]:
        return learn_alias(
            conn,
            req.raw_name,
            req.measurement,
            dataset_type=req.dataset_type,
            lab_vendor=req.lab_vendor,
            added_by=req.added_by,
        )

    try:
        return _db(fetch)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


# ------------------------------------------------------------------- browse


@router.get("/pwls/browse")
def browse_pwls(
    parent: Optional[str] = Query(
        default=None,
        description="Parent PWLS property name. Omit for root children.",
    ),
    search: Optional[str] = Query(default=None, description="Case-insensitive filter"),
    limit: int = Query(default=500, ge=1, le=5000),
) -> Dict[str, Any]:
    """Walk the PWLS property tree one level at a time.

    For each node returned we annotate whether the internal vocabulary has
    already wired it (`wired=True` means there's a row in
    `measurement_pwls_map` pointing at this PWLS name). The dropdown uses
    this to badge "Browse all PWLS…" entries.
    """

    def fetch(conn) -> Dict[str, Any]:
        params: list = []
        where: list[str] = ["property_name IS NOT NULL"]
        if parent is None or parent == "":
            where.append("(parent_name IS NULL OR parent_name = 'property')")
        else:
            where.append("parent_name = ?")
            params.append(parent)
        if search:
            where.append("LOWER(property_name) LIKE ?")
            params.append(f"%{search.lower()}%")
        sql = (
            "SELECT property_name, parent_name, quantity_type, base_unit, description, is_abstract "
            f"FROM pwls_properties WHERE {' AND '.join(where)} "
            "ORDER BY property_name LIMIT ?"
        )
        params.append(limit)
        try:
            rows = conn.execute(sql, params).fetchall()
        except Exception:
            rows = []

        wired_names = set()
        try:
            wired_rows = conn.execute(
                "SELECT pwls_name FROM measurement_pwls_map WHERE pwls_name IS NOT NULL"
            ).fetchall()
            wired_names = {r[0] for r in wired_rows}
        except Exception:
            pass

        items: List[Dict[str, Any]] = []
        for r in rows:
            name = r[0]
            has_children = False
            try:
                child_row = conn.execute(
                    "SELECT 1 FROM pwls_properties WHERE parent_name = ? LIMIT 1",
                    [name],
                ).fetchone()
                has_children = bool(child_row)
            except Exception:
                pass
            items.append(
                {
                    "name": name,
                    "parent": r[1],
                    "quantity": r[2],
                    "base_unit": r[3],
                    "description": r[4],
                    "is_abstract": bool(r[5]),
                    "wired": name in wired_names,
                    "has_children": has_children,
                }
            )
        return {"parent": parent, "search": search, "items": items}

    try:
        return _db(fetch)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
