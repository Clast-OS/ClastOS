"""Well, dataset, and curve operations."""
from typing import List, Dict, Any
import duckdb

from .current_user import get_current_user, get_project_id_and_name
from .delete_curve import hard_delete_curve
from .delete_dataset import hard_delete_dataset
from .trash import list_trash_items
from .trash_purge import purge_trash
from .trash_restore import restore_trash_item


def get_wells_with_datasets(conn: duckdb.DuckDBPyConnection) -> List[Dict[str, Any]]:
    """Get all wells with their datasets and curves."""
    well_rows = conn.execute("""
        SELECT w.well_id, w.well_name,
            (SELECT COUNT(DISTINCT c.curve_id) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND d2.is_active = TRUE AND c.is_active = TRUE AND c.point_count > 0) as curve_count,
            (SELECT MIN(c.depth_from) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND d2.is_active = TRUE AND c.is_active = TRUE AND c.point_count > 0) as depth_from,
            (SELECT MAX(c.depth_to) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND d2.is_active = TRUE AND c.is_active = TRUE AND c.point_count > 0) as depth_to,
            (SELECT MAX(d.date_loaded) FROM datasets d WHERE d.well_id = w.well_id AND d.is_active = TRUE) as date_loaded
        FROM wells w WHERE w.is_active = TRUE ORDER BY date_loaded DESC NULLS LAST
    """).fetchall()
    unit_system = conn.execute("SELECT unit_system FROM projects LIMIT 1").fetchone()
    unit = unit_system[0].upper() if unit_system else "M"
    wells = []
    for wr in well_rows:
        well_id = wr[0]
        ds_rows = conn.execute("SELECT d.dataset_id, d.dataset_name, d.dataset_type FROM datasets d WHERE d.well_id = ? AND d.is_active = TRUE AND EXISTS (SELECT 1 FROM curves c WHERE c.dataset_id = d.dataset_id AND c.is_active = TRUE AND c.point_count > 0) ORDER BY d.dataset_name", [well_id]).fetchall()
        datasets = []
        for dr in ds_rows:
            c_rows = conn.execute("SELECT curve_id, curve_name, unit_original, curve_type, point_count FROM curves WHERE dataset_id = ? AND is_active = TRUE AND point_count > 0 ORDER BY curve_name", [dr[0]]).fetchall()
            datasets.append({"id": dr[0], "name": dr[1], "dataset_type": dr[2], "curves": [{"curve_id": c[0], "name": c[1], "unit": c[2], "category": c[3], "point_count": c[4]} for c in c_rows]})
        zd_rows = conn.execute("SELECT id, name, kind FROM zone_datasets WHERE well_id = ? ORDER BY name", [well_id]).fetchall()
        for zr in zd_rows:
            zone_rows = conn.execute(
                "SELECT id, zone_name, top_md, base_md FROM zone_slots WHERE dataset_id = ? AND parent_slot_id IS NULL AND zone_name IS NOT NULL AND TRIM(zone_name) <> '' ORDER BY top_md",
                [zr[0]],
            ).fetchall()
            datasets.append({
                "id": zr[0],
                "name": zr[1],
                "dataset_type": "zonation",
                "curves": [],
                "zones": [{"id": z[0], "name": z[1], "top_md": z[2], "base_md": z[3]} for z in zone_rows],
            })
        wells.append({"well_id": well_id, "well_name": wr[1], "curve_count": wr[2], "depth_from": round(wr[3], 2) if wr[3] is not None else 0.0, "depth_to": round(wr[4], 2) if wr[4] is not None else 0.0, "unit_system": unit, "date_loaded": wr[5].isoformat() if wr[5] is not None and hasattr(wr[5], 'isoformat') else str(wr[5]) if wr[5] is not None else None, "datasets": datasets})
    return wells


def soft_delete_well(conn: duckdb.DuckDBPyConnection, well_id: str) -> str:
    """Soft-delete a well. Returns well name."""
    existing = conn.execute("SELECT well_name FROM wells WHERE well_id = ? AND is_active = TRUE", [well_id]).fetchone()
    if not existing:
        raise FileNotFoundError("Well not found")
    conn.execute("UPDATE wells SET is_active = FALSE WHERE well_id = ? AND is_active = TRUE", [well_id])
    return existing[0]


def delete_text_curve_row(conn: duckdb.DuckDBPyConnection, curve_id: str, depth: float) -> int:
    """Delete a single text curve data row."""
    return conn.execute("DELETE FROM text_curve_data WHERE curve_id = ? AND depth = ?", [curve_id, depth]).rowcount


def get_text_curve_rows(conn: duckdb.DuckDBPyConnection, curve_id: str) -> List[Dict[str, Any]]:
    """Get all text curve data rows for a curve."""
    rows = conn.execute("SELECT depth, value FROM text_curve_data WHERE curve_id = ? ORDER BY depth", [curve_id]).fetchall()
    return [{"depth": r[0], "value": r[1]} for r in rows]
