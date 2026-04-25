"""Dataset naming and depth conversion utilities."""
import duckdb


def get_unique_dataset_name(conn: duckdb.DuckDBPyConnection, well_id: str, base_name: str) -> str:
    """Return base_name if unique for this well, otherwise base_name_2, base_name_3, etc."""
    rows = conn.execute(
        "SELECT d.dataset_name FROM datasets d WHERE d.well_id = ? "
        "AND d.is_active = TRUE AND d.dataset_name LIKE ? "
        "AND EXISTS (SELECT 1 FROM curves c WHERE c.dataset_id = d.dataset_id "
        "AND c.is_active = TRUE AND c.point_count > 0)",
        [well_id, f"{base_name}%"],
    ).fetchall()
    existing = {r[0] for r in rows}
    if base_name not in existing:
        return base_name
    counter = 2
    while True:
        candidate = f"{base_name}_{counter}"
        if candidate not in existing:
            return candidate
        counter += 1


def convert_depth(depth: float, from_unit: str, to_unit: str) -> float:
    """Convert depth between ft and m."""
    if from_unit == to_unit:
        return depth
    if from_unit == 'ft' and to_unit == 'm':
        return depth * 0.3048
    if from_unit == 'm' and to_unit == 'ft':
        return depth / 0.3048
    return depth
