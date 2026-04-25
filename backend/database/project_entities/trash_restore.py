"""Project trash restore helpers."""
import duckdb


def restore_trash_item(conn: duckdb.DuckDBPyConnection, item_type: str, item_id: str) -> str:
    """Restore a soft-deleted item. Returns its display name."""
    if item_type == "well":
        return _restore_well(conn, item_id)
    if item_type == "dataset":
        return _restore_dataset(conn, item_id)
    if item_type == "curve":
        return _restore_curve(conn, item_id)
    raise ValueError("Unsupported trash item type")


def _restore_well(conn: duckdb.DuckDBPyConnection, well_id: str) -> str:
    row = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
    if not row:
        raise FileNotFoundError("Well not found")
    conn.execute("UPDATE wells SET is_active = TRUE WHERE well_id = ?", [well_id])
    return row[0]


def _restore_dataset(conn: duckdb.DuckDBPyConnection, dataset_id: str) -> str:
    row = conn.execute(
        "SELECT dataset_name, well_id FROM datasets WHERE dataset_id = ?",
        [dataset_id],
    ).fetchone()
    if not row:
        raise FileNotFoundError("Dataset not found")
    conn.execute("UPDATE wells SET is_active = TRUE WHERE well_id = ?", [row[1]])
    conn.execute("UPDATE datasets SET is_active = TRUE WHERE dataset_id = ?", [dataset_id])
    conn.execute("UPDATE curves SET is_active = TRUE WHERE dataset_id = ?", [dataset_id])
    return row[0]


def _restore_curve(conn: duckdb.DuckDBPyConnection, curve_id: str) -> str:
    row = conn.execute(
        "SELECT curve_name, dataset_id, well_id FROM curves WHERE curve_id = ?",
        [curve_id],
    ).fetchone()
    if not row:
        raise FileNotFoundError("Curve not found")
    conn.execute("UPDATE wells SET is_active = TRUE WHERE well_id = ?", [row[2]])
    conn.execute("UPDATE datasets SET is_active = TRUE WHERE dataset_id = ?", [row[1]])
    conn.execute("UPDATE curves SET is_active = TRUE WHERE curve_id = ?", [curve_id])
    return row[0]
