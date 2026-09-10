from __future__ import annotations

from services.curve_requirement_sql import measurement_expr, requirement_expr


def curve_rows(conn, requirement: dict, well_ids: list[str]) -> list[dict]:
    if not well_ids or not requirement.get("value"):
        return []
    axis, value = requirement.get("axis", "measurement"), requirement["value"]
    sql = f"""
        SELECT c.curve_id, c.curve_name, {measurement_expr("c")}, c.point_count,
               COALESCE(c.depth_from, 0.0), COALESCE(c.depth_to, 0.0),
               w.well_id, w.well_name, d.dataset_id, d.dataset_name, d.dataset_type
        FROM curves c JOIN datasets d ON c.dataset_id = d.dataset_id
        JOIN wells w ON d.well_id = w.well_id
        WHERE c.is_active = TRUE AND d.is_active = TRUE AND w.is_active = TRUE
          AND {requirement_expr(axis, "c")}
          AND w.well_id IN ({",".join("?" * len(well_ids))})
        ORDER BY w.well_name, d.dataset_name, c.curve_name
    """
    return [_payload(row, requirement, idx) for idx, row in enumerate(conn.execute(sql, [value, *well_ids]).fetchall())]


def well_ids(conn) -> list[str]:
    rows = conn.execute("SELECT well_id FROM wells WHERE is_active = TRUE ORDER BY well_name").fetchall()
    return [row[0] for row in rows]


def _payload(row, requirement: dict, idx: int) -> dict:
    return {
        "curve_id": row[0], "curve_name": row[1], "measurement": row[2],
        "point_count": row[3], "depth_range_md": [row[4], row[5]],
        "well_id": row[6], "well_name": row[7], "dataset_id": row[8],
        "dataset_name": row[9], "dataset_type": row[10],
        "requirement": requirement, "requirement_index": idx, "zones": [],
    }
