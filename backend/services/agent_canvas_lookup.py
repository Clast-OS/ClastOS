from __future__ import annotations

from typing import Any

from services.curve_requirement_sql import measurement_expr, mnemonic_expr


def find_canvas_curve(conn, project_id: str, well_id: str | None, name: str | None, measurement: str | None) -> dict[str, Any] | None:
    meas = measurement_expr("c")
    mnemonic = mnemonic_expr("c")
    params: list[Any] = [project_id]
    where = ["w.project_id = ?", "w.is_active = TRUE", "d.is_active = TRUE", "c.is_active = TRUE"]
    if well_id:
        where.append("w.well_id = ?")
        params.append(well_id)
    name_text = (name or "").strip()
    if name_text:
        where.append(f"(UPPER(c.curve_name)=UPPER(?) OR UPPER(COALESCE(c.curve_name_original,''))=UPPER(?) OR UPPER({mnemonic})=UPPER(?) OR LOWER({meas})=LOWER(?))")
        params.extend([name_text, name_text, name_text, name_text])
    if measurement:
        where.append(f"LOWER({meas}) = LOWER(?)")
        params.append(measurement.strip())
    if not name_text and not measurement:
        return None
    sql = f"""
        SELECT c.curve_id, c.curve_name, c.unit, w.well_id, w.well_name,
               {meas} AS measurement, c.point_count
        FROM curves c
        JOIN datasets d ON d.dataset_id = c.dataset_id
        JOIN wells w ON w.well_id = d.well_id
        WHERE {' AND '.join(where)}
        ORDER BY CASE
          WHEN UPPER(c.curve_name)=UPPER(?) THEN 0
          WHEN UPPER(COALESCE(c.curve_name_original,''))=UPPER(?) THEN 1
          ELSE 2 END, c.point_count DESC
        LIMIT 1
    """
    params.extend([name_text, name_text])
    row = conn.execute(sql, params).fetchone()
    if row is None:
        return None
    return {
        "curve_id": row[0],
        "curve_name": row[1],
        "unit": row[2],
        "well_id": row[3],
        "well_name": row[4],
        "measurement": row[5],
        "point_count": row[6],
    }


def matching_curve_ids(conn, project_id: str, well_id: str | None, name: str | None, measurement: str | None) -> set[str]:
    meas = measurement_expr("c")
    mnemonic = mnemonic_expr("c")
    params: list[Any] = [project_id]
    where = ["w.project_id = ?", "w.is_active = TRUE", "d.is_active = TRUE", "c.is_active = TRUE"]
    if well_id:
        where.append("w.well_id = ?")
        params.append(well_id)
    if name:
        text = name.strip()
        where.append(f"(UPPER(c.curve_name)=UPPER(?) OR UPPER(COALESCE(c.curve_name_original,''))=UPPER(?) OR UPPER({mnemonic})=UPPER(?) OR LOWER({meas})=LOWER(?))")
        params.extend([text, text, text, text])
    if measurement:
        where.append(f"LOWER({meas}) = LOWER(?)")
        params.append(measurement.strip())
    if not name and not measurement:
        return set()
    sql = f"SELECT c.curve_id FROM curves c JOIN datasets d ON d.dataset_id=c.dataset_id JOIN wells w ON w.well_id=d.well_id WHERE {' AND '.join(where)}"
    return {row[0] for row in conn.execute(sql, params).fetchall()}
