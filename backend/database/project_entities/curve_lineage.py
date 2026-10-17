"""Curve lineage helpers for deletes."""
import duckdb


def descendant_curve_ids(conn: duckdb.DuckDBPyConnection, curve_id: str) -> list[str]:
    """Return descendant curves ordered deepest-first."""
    rows = conn.execute(
        """
        WITH RECURSIVE lineage(curve_id, depth) AS (
            SELECT curve_id, 1 FROM curves WHERE parent_curve_id = ?
            UNION ALL
            SELECT c.curve_id, lineage.depth + 1
            FROM curves c JOIN lineage ON c.parent_curve_id = lineage.curve_id
        )
        SELECT curve_id, MAX(depth) AS depth
        FROM lineage GROUP BY curve_id ORDER BY depth DESC, curve_id
        """,
        [curve_id],
    ).fetchall()
    return [row[0] for row in rows]


def dataset_curve_delete_order(conn: duckdb.DuckDBPyConnection, dataset_id: str) -> list[str]:
    """Return active dataset curves in leaf-to-root delete order."""
    rows = conn.execute(
        "SELECT curve_id, parent_curve_id FROM curves WHERE dataset_id = ? AND is_active = TRUE",
        [dataset_id],
    ).fetchall()
    parents = {curve_id: parent_id for curve_id, parent_id in rows}
    children: dict[str, set[str]] = {curve_id: set() for curve_id in parents}
    for curve_id, parent_id in rows:
        if parent_id in children:
            children[parent_id].add(curve_id)
    remaining, order = set(parents), []
    while remaining:
        leaves = sorted(curve_id for curve_id in remaining if not (children[curve_id] & remaining))
        if not leaves:
            leaves = sorted(remaining)
        order.extend(leaves)
        remaining.difference_update(leaves)
    return order
