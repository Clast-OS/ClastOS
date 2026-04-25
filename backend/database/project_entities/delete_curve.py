"""Curve delete helper."""
import duckdb


def hard_delete_curve(conn: duckdb.DuckDBPyConnection, curve_id: str) -> str:
    """Hard-delete a curve and its curve-owned rows. Returns curve name."""
    existing = conn.execute(
        "SELECT curve_name FROM curves WHERE curve_id = ?",
        [curve_id],
    ).fetchone()
    if not existing:
        raise FileNotFoundError("Curve not found")
    conn.execute(
        "UPDATE curves SET parent_curve_id = NULL WHERE parent_curve_id = ?",
        [curve_id],
    )
    conn.execute("DELETE FROM depth_gaps WHERE curve_id = ?", [curve_id])
    conn.execute("DELETE FROM text_curve_data WHERE curve_id = ?", [curve_id])
    conn.execute("DELETE FROM curve_data WHERE curve_id = ?", [curve_id])
    conn.execute("DELETE FROM curves WHERE curve_id = ?", [curve_id])
    return existing[0]
