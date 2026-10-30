"""Nested inventory view: wells with datasets, curves, and zones.

Project-scoped canonical well tree for agent, slash, and renderer paths.
"""
from __future__ import annotations

import json
from typing import Any

import duckdb


def inventory_wells(
    conn: duckdb.DuckDBPyConnection, project_id: str
) -> list[dict[str, Any]]:
    """Return the nested well tree for one project."""
    well_rows = conn.execute(
        """
        SELECT w.well_id, w.well_name,
            (SELECT COUNT(DISTINCT c.curve_id) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND d2.is_active = TRUE AND c.is_active = TRUE AND c.point_count > 0) as curve_count,
            (SELECT MIN(c.depth_from) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND d2.is_active = TRUE AND c.is_active = TRUE AND c.point_count > 0) as depth_from,
            (SELECT MAX(c.depth_to) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND d2.is_active = TRUE AND c.is_active = TRUE AND c.point_count > 0) as depth_to,
            (SELECT MAX(d.date_loaded) FROM datasets d WHERE d.well_id = w.well_id AND d.is_active = TRUE) as date_loaded
        FROM wells w WHERE w.is_active = TRUE AND w.project_id = ?
        ORDER BY date_loaded DESC NULLS LAST
        """,
        [project_id],
    ).fetchall()
    unit_row = conn.execute(
        "SELECT unit_system FROM projects WHERE project_id = ?", [project_id]
    ).fetchone()
    unit = unit_row[0].upper() if unit_row and unit_row[0] else "M"
    wells = []
    for wr in well_rows:
        well_id = wr[0]
        datasets = _log_datasets(conn, well_id) + _zonations(conn, well_id)
        wells.append(
            {
                "well_id": well_id,
                "well_name": wr[1],
                "curve_count": wr[2],
                "depth_from": round(wr[3], 2) if wr[3] is not None else 0.0,
                "depth_to": round(wr[4], 2) if wr[4] is not None else 0.0,
                "unit_system": unit,
                "date_loaded": wr[5].isoformat()
                if wr[5] is not None and hasattr(wr[5], "isoformat")
                else str(wr[5])
                if wr[5] is not None
                else None,
                "datasets": datasets,
                "shift_tables": _shift_tables(conn, well_id),
            }
        )
    return wells


def _dataset_waveform_channels(
    conn: duckdb.DuckDBPyConnection, well_id: str
) -> dict[str, list[dict[str, Any]]]:
    """Stored waveform channels per dataset, keyed by dataset_id.

    Read from the ``waveform_channels`` table rather than the datasets JSON
    summary: the tree must show what is actually stored — and processable by
    the Sonic Lab — not what a load once advertised.
    """
    rows = conn.execute(
        "SELECT dataset_id, channel_name, shape, value_dtype, n_levels"
        " FROM waveform_channels WHERE well_id = ? AND is_active = TRUE"
        " ORDER BY channel_name",
        [well_id],
    ).fetchall()
    by_dataset: dict[str, list[dict[str, Any]]] = {}
    for dataset_id, name, shape_json, dtype, n_levels in rows:
        try:
            shape = [int(value) for value in json.loads(shape_json or "[]")]
        except (TypeError, ValueError):
            shape = []
        by_dataset.setdefault(dataset_id, []).append(
            {
                "channel_name": name,
                "shape": shape,
                "value_dtype": dtype,
                "n_levels": int(n_levels),
            }
        )
    return by_dataset


def _log_datasets(
    conn: duckdb.DuckDBPyConnection, well_id: str
) -> list[dict[str, Any]]:
    ds_rows = conn.execute(
        "SELECT d.dataset_id, d.dataset_name, d.dataset_type FROM datasets d"
        " WHERE d.well_id = ? AND d.is_active = TRUE"
        " AND EXISTS (SELECT 1 FROM curves c WHERE c.dataset_id = d.dataset_id"
        " AND c.is_active = TRUE AND c.point_count > 0)"
        " ORDER BY d.dataset_name",
        [well_id],
    ).fetchall()
    waveforms = _dataset_waveform_channels(conn, well_id)
    datasets = []
    for dr in ds_rows:
        c_rows = conn.execute(
            "SELECT curve_id, curve_name, unit_original, curve_type, point_count,"
            " COALESCE(curve_group, '')"
            " FROM curves WHERE dataset_id = ? AND is_active = TRUE"
            " AND point_count > 0 ORDER BY curve_name",
            [dr[0]],
        ).fetchall()
        datasets.append(
            {
                "id": dr[0],
                "name": dr[1],
                "dataset_type": dr[2],
                "waveform_channels": waveforms.get(dr[0], []),
                "curves": [
                    {
                        "curve_id": c[0],
                        "name": c[1],
                        "unit": c[2],
                        "category": c[3],
                        "point_count": c[4],
                        # Named sub-folder inside the dataset ("" = ungrouped);
                        # the browser nests grouped curves under their group.
                        "curve_group": c[5] or None,
                    }
                    for c in c_rows
                ],
            }
        )
    return datasets


def _zonations(
    conn: duckdb.DuckDBPyConnection, well_id: str
) -> list[dict[str, Any]]:
    zd_rows = conn.execute(
        "SELECT id, name, kind FROM zone_datasets WHERE well_id = ? ORDER BY name",
        [well_id],
    ).fetchall()
    zonations = []
    for zr in zd_rows:
        zone_rows = conn.execute(
            "SELECT id, zone_name, top_md, base_md FROM zone_slots"
            " WHERE dataset_id = ? AND parent_slot_id IS NULL"
            " AND zone_name IS NOT NULL AND TRIM(zone_name) <> '' ORDER BY top_md",
            [zr[0]],
        ).fetchall()
        zonations.append(
            {
                "id": zr[0],
                "name": zr[1],
                "dataset_type": "zonation",
                "curves": [],
                "zones": [
                    {"id": z[0], "name": z[1], "top_md": z[2], "base_md": z[3]}
                    for z in zone_rows
                ],
            }
        )
    return zonations


def _shift_tables(conn, well_id: str) -> list[dict]:
    try:
        rows = conn.execute(
            "SELECT table_id, table_name FROM depth_shift_tables WHERE well_id = ? AND is_active = TRUE ORDER BY table_name",
            [well_id],
        ).fetchall()
    except Exception:
        return []
    return [{"id": r[0], "name": r[1]} for r in rows]
