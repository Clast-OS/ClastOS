"""Dataset delete helper."""
import duckdb


def hard_delete_dataset(conn: duckdb.DuckDBPyConnection, dataset_id: str) -> str:
    """Hard-delete a dataset and its curve-owned rows. Returns dataset name."""
    existing = conn.execute(
        "SELECT dataset_name FROM datasets WHERE dataset_id = ?",
        [dataset_id],
    ).fetchone()
    if not existing:
        raise FileNotFoundError("Dataset not found")
    curve_ids = [row[0] for row in conn.execute(
        "SELECT curve_id FROM curves WHERE dataset_id = ?",
        [dataset_id],
    ).fetchall()]
    if curve_ids:
        placeholders = ",".join(["?"] * len(curve_ids))
        conn.execute(
            f"UPDATE curves SET parent_curve_id = NULL WHERE parent_curve_id IN ({placeholders})",
            curve_ids,
        )
        conn.execute(
            f"DELETE FROM depth_gaps WHERE curve_id IN ({placeholders})",
            curve_ids,
        )
    conn.execute(
        "DELETE FROM text_curve_data WHERE curve_id IN (SELECT curve_id FROM curves WHERE dataset_id = ?)",
        [dataset_id],
    )
    conn.execute(
        "DELETE FROM curve_data WHERE curve_id IN (SELECT curve_id FROM curves WHERE dataset_id = ?)",
        [dataset_id],
    )
    conn.execute("DELETE FROM curves WHERE dataset_id = ?", [dataset_id])
    conn.execute("DELETE FROM datasets WHERE dataset_id = ?", [dataset_id])
    return existing[0]
