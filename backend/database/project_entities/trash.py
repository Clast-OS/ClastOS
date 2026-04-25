"""Project trash listing helpers."""
from typing import Any, Dict, List
import duckdb


def list_trash_items(conn: duckdb.DuckDBPyConnection) -> List[Dict[str, Any]]:
    """List top-level inactive project items."""
    items: List[Dict[str, Any]] = []
    items.extend(_trashed_wells(conn))
    items.extend(_trashed_datasets(conn))
    items.extend(_trashed_curves(conn))
    return items


def _trashed_wells(conn: duckdb.DuckDBPyConnection) -> List[Dict[str, Any]]:
    rows = conn.execute("""
        SELECT well_id, well_name FROM wells
        WHERE is_active = FALSE ORDER BY well_name
    """).fetchall()
    return [{"id": r[0], "type": "well", "name": r[1], "parent": None} for r in rows]


def _trashed_datasets(conn: duckdb.DuckDBPyConnection) -> List[Dict[str, Any]]:
    rows = conn.execute("""
        SELECT d.dataset_id, d.dataset_name, w.well_name, COUNT(c.curve_id)
        FROM datasets d JOIN wells w ON w.well_id = d.well_id
        LEFT JOIN curves c ON c.dataset_id = d.dataset_id
        WHERE d.is_active = FALSE AND w.is_active = TRUE
        GROUP BY d.dataset_id, d.dataset_name, w.well_name
        ORDER BY w.well_name, d.dataset_name
    """).fetchall()
    return [
        {"id": r[0], "type": "dataset", "name": r[1], "parent": r[2], "child_count": r[3]}
        for r in rows
    ]


def _trashed_curves(conn: duckdb.DuckDBPyConnection) -> List[Dict[str, Any]]:
    rows = conn.execute("""
        SELECT c.curve_id, c.curve_name, d.dataset_name, w.well_name
        FROM curves c
        JOIN datasets d ON d.dataset_id = c.dataset_id
        JOIN wells w ON w.well_id = c.well_id
        WHERE c.is_active = FALSE AND d.is_active = TRUE AND w.is_active = TRUE
        ORDER BY w.well_name, d.dataset_name, c.curve_name
    """).fetchall()
    return [
        {"id": r[0], "type": "curve", "name": r[1], "parent": f"{r[3]} / {r[2]}"}
        for r in rows
    ]
