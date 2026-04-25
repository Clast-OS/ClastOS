"""Well, dataset, and curve operations."""
from typing import List, Dict, Any
import duckdb


def get_wells_with_datasets(conn: duckdb.DuckDBPyConnection) -> List[Dict[str, Any]]:
    """Get all wells with their datasets and curves."""
    well_rows = conn.execute("""
        SELECT w.well_id, w.well_name,
            (SELECT COUNT(DISTINCT c.curve_id) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND c.point_count > 0) as curve_count,
            (SELECT MIN(c.depth_from) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND c.point_count > 0) as depth_from,
            (SELECT MAX(c.depth_to) FROM curves c JOIN datasets d2 ON d2.dataset_id = c.dataset_id WHERE d2.well_id = w.well_id AND c.point_count > 0) as depth_to,
            (SELECT MAX(d.date_loaded) FROM datasets d WHERE d.well_id = w.well_id) as date_loaded
        FROM wells w WHERE w.is_active = TRUE ORDER BY date_loaded DESC NULLS LAST
    """).fetchall()
    unit_system = conn.execute("SELECT unit_system FROM projects LIMIT 1").fetchone()
    unit = unit_system[0].upper() if unit_system else "M"
    wells = []
    for wr in well_rows:
        well_id = wr[0]
        ds_rows = conn.execute("SELECT d.dataset_id, d.dataset_name, d.dataset_type FROM datasets d WHERE d.well_id = ? AND EXISTS (SELECT 1 FROM curves c WHERE c.dataset_id = d.dataset_id AND c.point_count > 0) ORDER BY d.dataset_name", [well_id]).fetchall()
        datasets = []
        for dr in ds_rows:
            c_rows = conn.execute("SELECT curve_id, curve_name, unit_original, curve_type, point_count FROM curves WHERE dataset_id = ? AND point_count > 0 ORDER BY curve_name", [dr[0]]).fetchall()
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
    existing = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
    if not existing:
        raise FileNotFoundError("Well not found")
    conn.execute("UPDATE wells SET is_active = FALSE WHERE well_id = ?", [well_id])
    return existing[0]


def hard_delete_dataset(conn: duckdb.DuckDBPyConnection, dataset_id: str) -> str:
    """Hard-delete a dataset and all its curves. Returns dataset name."""
    existing = conn.execute("SELECT dataset_name FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()
    if not existing:
        raise FileNotFoundError("Dataset not found")
    curve_ids = [r[0] for r in conn.execute("SELECT curve_id FROM curves WHERE dataset_id = ?", [dataset_id]).fetchall()]
    if not curve_ids:
        conn.execute("DELETE FROM datasets WHERE dataset_id = ?", [dataset_id])
        return existing[0]
    placeholders = ",".join(["?"] * len(curve_ids))
    conn.execute(f"UPDATE curves SET parent_curve_id = NULL WHERE parent_curve_id IN ({placeholders})", curve_ids)
    conn.execute("DELETE FROM text_curve_data WHERE curve_id IN (SELECT curve_id FROM curves WHERE dataset_id = ?)", [dataset_id])
    conn.execute("DELETE FROM curve_data WHERE curve_id IN (SELECT curve_id FROM curves WHERE dataset_id = ?)", [dataset_id])
    conn.execute("DELETE FROM curves WHERE dataset_id = ?", [dataset_id])
    for table in conn.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = 'main'").fetchall():
        t = table[0]
        try:
            conn.execute(f"DELETE FROM {t} WHERE dataset_id = ?", [dataset_id])
        except Exception:
            pass
    conn.execute("DELETE FROM datasets WHERE dataset_id = ?", [dataset_id])
    return existing[0]


def hard_delete_curve(conn: duckdb.DuckDBPyConnection, curve_id: str) -> str:
    """Hard-delete a curve. Returns curve name."""
    existing = conn.execute("SELECT curve_name FROM curves WHERE curve_id = ?", [curve_id]).fetchone()
    if not existing:
        raise FileNotFoundError("Curve not found")
    conn.execute("DELETE FROM text_curve_data WHERE curve_id = ?", [curve_id])
    conn.execute("DELETE FROM curve_data WHERE curve_id = ?", [curve_id])
    conn.execute("DELETE FROM curves WHERE curve_id = ?", [curve_id])
    return existing[0]


def delete_text_curve_row(conn: duckdb.DuckDBPyConnection, curve_id: str, depth: float) -> int:
    """Delete a single text curve data row."""
    return conn.execute("DELETE FROM text_curve_data WHERE curve_id = ? AND depth = ?", [curve_id, depth]).rowcount


def get_text_curve_rows(conn: duckdb.DuckDBPyConnection, curve_id: str) -> List[Dict[str, Any]]:
    """Get all text curve data rows for a curve."""
    rows = conn.execute("SELECT depth, value FROM text_curve_data WHERE curve_id = ? ORDER BY depth", [curve_id]).fetchall()
    return [{"depth": r[0], "value": r[1]} for r in rows]


def get_current_user(conn: duckdb.DuckDBPyConnection) -> tuple:
    """Get the current user from the database."""
    return conn.execute("SELECT user_id, username FROM users LIMIT 1").fetchone()


def get_project_id_and_name(conn: duckdb.DuckDBPyConnection) -> tuple:
    """Get the current project ID and name."""
    return conn.execute("SELECT project_id, project_name FROM projects LIMIT 1").fetchone()
