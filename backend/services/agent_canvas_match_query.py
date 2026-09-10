from __future__ import annotations

from typing import Any

from services.curve_requirement_sql import measurement_expr, mnemonic_expr


def canvas_curve_matches(conn, project_id: str, well_id: str | None, name: str | None, measurement: str | None, dataset_name: str | None = None) -> list[dict[str, Any]]:
    meas = measurement_expr("c")
    mnemonic = mnemonic_expr("c")
    params: list[Any] = [project_id]
    where = ["w.project_id = ?", "w.is_active = TRUE", "d.is_active = TRUE", "c.is_active = TRUE"]
    _scope_filters(where, params, well_id, dataset_name)
    name_text = (name or "").strip()
    if name_text:
        where.append(
            f"(UPPER(c.curve_name)=UPPER(?) OR UPPER(COALESCE(c.curve_name_original,''))=UPPER(?) "
            f"OR UPPER({mnemonic})=UPPER(?) OR LOWER({meas})=LOWER(?))"
        )
        params.extend([name_text, name_text, name_text, name_text])
    if measurement:
        where.append(f"LOWER({meas}) = LOWER(?)")
        params.append(measurement.strip())
    if not name_text and not measurement:
        return []
    sql = f"""
        SELECT c.curve_id, c.curve_name, c.unit, w.well_id, w.well_name,
               {meas} AS measurement, c.point_count, d.dataset_id, d.dataset_name
        FROM curves c
        JOIN datasets d ON d.dataset_id = c.dataset_id
        JOIN wells w ON w.well_id = d.well_id
        WHERE {' AND '.join(where)}
        ORDER BY CASE
          WHEN UPPER(c.curve_name)=UPPER(?) THEN 0
          WHEN UPPER(COALESCE(c.curve_name_original,''))=UPPER(?) THEN 1
          ELSE 2 END, c.point_count DESC
    """
    params.extend([name_text, name_text])
    return [_curve(row) for row in conn.execute(sql, params).fetchall()]


def _curve(row) -> dict[str, Any]:
    return {
        "curve_id": row[0],
        "curve_name": row[1],
        "unit": row[2],
        "well_id": row[3],
        "well_name": row[4],
        "measurement": row[5],
        "point_count": row[6],
        "dataset_id": row[7],
        "dataset_name": row[8],
    }


def _scope_filters(where: list[str], params: list[Any], well_id: str | None, dataset_name: str | None) -> None:
    if well_id:
        text = well_id.strip()
        where.append("(w.well_id = ? OR LOWER(w.well_name) = LOWER(?))")
        params.extend([text, text])
    if dataset_name:
        where.append("LOWER(d.dataset_name) = LOWER(?)")
        params.append(dataset_name.strip())
