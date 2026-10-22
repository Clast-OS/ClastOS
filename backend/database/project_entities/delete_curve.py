"""Curve delete helper."""
import duckdb
from .curve_lineage import descendant_curve_ids
from .trash_purge import detach_lineage_link


def hard_delete_curve(conn: duckdb.DuckDBPyConnection, curve_id: str) -> str:
    """Deactivate a curve and detach lineage descendants. Returns curve name."""
    existing = conn.execute(
        "SELECT curve_name FROM curves WHERE curve_id = ? AND is_active = TRUE",
        [curve_id],
    ).fetchone()
    if not existing:
        raise FileNotFoundError("Curve not found")
    for child_id in descendant_curve_ids(conn, curve_id):
        detach_lineage_link(conn, child_id)
    conn.execute("UPDATE curves SET is_active = FALSE WHERE curve_id = ? AND is_active = TRUE", [curve_id])
    return existing[0]
