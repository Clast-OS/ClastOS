from __future__ import annotations


def curve_payload(conn, row: dict) -> dict:
    depths, values, flags = _curve_data(conn, row["curve_id"])
    return {**row, "depth": depths, "values": values, "quality_flags": flags}


def dataset_payload(row: dict) -> dict:
    return {
        "dataset_id": row.get("dataset_id"),
        "dataset_name": row.get("dataset_name"),
        "dataset_type": row.get("dataset_type"),
        "well_id": row.get("well_id"),
        "well_name": row.get("well_name"),
    }


def well_payload(row: dict) -> dict:
    return {"well_id": row.get("well_id"), "well_name": row.get("well_name")}


def project_payload(conn) -> dict:
    row = conn.execute(
        "SELECT project_id, project_name, unit_system FROM projects LIMIT 1"
    ).fetchone()
    if not row:
        return {"unit_system": "m"}
    return {"project_id": row[0], "project_name": row[1], "unit_system": row[2]}


def dataframe_payload(conn, rows: list[dict]) -> dict:
    curves = [curve_payload(conn, row) for row in rows]
    columns = ["depth"] + _column_names(curves)
    depths = sorted({depth for curve in curves for depth in curve["depth"]})
    table_rows = []
    maps = [_value_map(curve) for curve in curves]
    for depth in depths:
        item = {"depth": depth}
        for idx, values in enumerate(maps):
            item[columns[idx + 1]] = values.get(depth)
        table_rows.append(item)
    return {"columns": columns, "rows": table_rows, "curves": curves}


def _curve_data(conn, curve_id: str) -> tuple[list[float], list[float], list[int]]:
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [curve_id],
    ).fetchall()
    return ([float(r[0]) for r in rows], [float(r[1]) for r in rows], [int(r[2]) for r in rows])


def _value_map(curve: dict) -> dict[float, float]:
    return dict(zip(curve["depth"], curve["values"], strict=False))


def _column_names(curves: list[dict]) -> list[str]:
    seen: dict[str, int] = {}
    names: list[str] = []
    for idx, curve in enumerate(curves):
        base = str(curve.get("curve_name") or f"curve_{idx + 1}")
        seen[base] = seen.get(base, 0) + 1
        names.append(base if seen[base] == 1 else f"{base}_{seen[base]}")
    return names
