"""Dataset delete helper."""
import duckdb
from .curve_lineage import dataset_curve_delete_order
from .delete_curve import hard_delete_curve


def hard_delete_dataset(conn: duckdb.DuckDBPyConnection, dataset_id: str) -> str:
    """Deactivate a dataset and its curves. Returns dataset name."""
    existing = conn.execute(
        "SELECT dataset_name FROM datasets WHERE dataset_id = ? AND is_active = TRUE",
        [dataset_id],
    ).fetchone()
    if not existing:
        raise FileNotFoundError("Dataset not found")
    for curve_id in dataset_curve_delete_order(conn, dataset_id):
        hard_delete_curve(conn, curve_id)
    conn.execute("UPDATE datasets SET is_active = FALSE WHERE dataset_id = ? AND is_active = TRUE", [dataset_id])
    return existing[0]
