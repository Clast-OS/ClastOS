from __future__ import annotations

from typing import Any

from services.inventory_count import inventory_count


def preview_project_inventory(conn: Any, req: Any) -> dict[str, Any]:
    wells = _count_wells(conn, req.well_ids)
    datasets = _count_datasets(conn, req.well_ids)
    curves = _count_curves(conn, req.well_ids, req.dataset_ids, req.measurements)
    return {
        "wells": wells,
        "datasets": datasets,
        "curves": curves,
        "filters_applied": req.model_dump(exclude_none=True),
    }


def _count_wells(conn: Any, well_ids: list[str] | None) -> int:
    if not well_ids:
        return inventory_count(conn, "SELECT COUNT(*) FROM wells")
    marks = ",".join(["?"] * len(well_ids))
    return inventory_count(conn, f"SELECT COUNT(*) FROM wells WHERE well_id IN ({marks})", well_ids)


def _count_datasets(conn: Any, well_ids: list[str] | None) -> int:
    if not well_ids:
        return inventory_count(conn, "SELECT COUNT(*) FROM datasets")
    marks = ",".join(["?"] * len(well_ids))
    sql = f"SELECT COUNT(*) FROM datasets WHERE well_id IN ({marks})"
    return inventory_count(conn, sql, list(well_ids))


def _count_curves(conn: Any, well_ids: list[str] | None, dataset_ids: list[str] | None, measurements: list[str] | None) -> int:
    filters: list[str] = []
    params: list[str] = []
    if well_ids:
        marks = ",".join(["?"] * len(well_ids))
        filters.append(f"dataset_id IN (SELECT dataset_id FROM datasets WHERE well_id IN ({marks}))")
        params.extend(well_ids)
    if dataset_ids:
        filters.append(f"dataset_id IN ({','.join(['?'] * len(dataset_ids))})")
        params.extend(dataset_ids)
    if measurements:
        filters.append(f"measurement IN ({','.join(['?'] * len(measurements))})")
        params.extend(measurements)
    where = f" WHERE {' AND '.join(filters)}" if filters else ""
    return inventory_count(conn, f"SELECT COUNT(*) FROM curves{where}", params)
