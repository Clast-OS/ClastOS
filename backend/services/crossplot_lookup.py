from __future__ import annotations

import duckdb

from database.display_defaults import get_display_defaults
from petrophysics import crossplot_templates

from .crossplot_resolution import alias_join_condition, resolve_term_matches
from .crossplot_utils import is_porosity, is_uuid


def resolve_curve(conn: duckdb.DuckDBPyConnection, term: str, well_ids: list[str], dataset_ids: list[str] | None = None) -> dict:
    if not term and well_ids:
        placeholders = ",".join(["?"] * len(well_ids))
        dataset_scope = dataset_ids or []
        dataset_sql = f" AND c.dataset_id IN ({','.join(['?'] * len(dataset_scope))})" if dataset_scope else ""
        measurement_key = "COALESCE(NULLIF(c.measurement, ''), COALESCE(a.quantity_type, pp.quantity_type), a.standard_mnemonic, c.curve_name)"
        sql = f"""SELECT COALESCE(MAX(pp.property_name), REPLACE({measurement_key}, '_', ' '), MAX(a.standard_mnemonic), MIN(c.curve_name)), COALESCE(MAX(a.standard_mnemonic), MIN(c.curve_name)), SUM(c.point_count), {measurement_key}, MAX(c.unit) FROM curves c JOIN datasets d ON d.dataset_id = c.dataset_id LEFT JOIN aliases a ON ({alias_join_condition('c')}) LEFT JOIN pwls_properties pp ON pp.property_id = a.pwls_property_id WHERE c.well_id IN ({placeholders}) AND c.is_active = TRUE AND d.is_active = TRUE{dataset_sql} AND {measurement_key} IS NOT NULL GROUP BY {measurement_key} ORDER BY 3 DESC LIMIT 20"""
        rows = conn.execute(sql, [*well_ids, *dataset_scope]).fetchall()
        matches = [{"well_id": "all", "well_name": "Suggested Types", "curve_id": row[1], "curve_name": row[1], "curve_name_original": None, "unit": row[4] or "", "point_count": int(row[2]), "resolved_via": "alias", "pwls_property": row[0], "quantity_type": row[3], "display_name": row[0]} for row in rows]
        return {"matches": matches}
    matches = []
    dataset_scope = dataset_ids or []
    for well_id in well_ids:
        well_name = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
        for match in resolve_term_matches(conn, well_id, term, dataset_scope):
            defaults = get_display_defaults(conn, match.curve_name)
            quantity_type = match.quantity_type or defaults.get("quantity_type")
            matches.append({"well_id": well_id, "well_name": well_name[0] if well_name else well_id, "curve_id": match.curve_id, "curve_name": match.curve_name, "curve_name_original": match.curve_name_original, "unit": match.unit, "point_count": match.point_count, "resolved_via": match.resolved_via, "pwls_property": match.pwls_property_name, "quantity_type": quantity_type, "display_name": defaults.get("display_name") or match.pwls_property_name or match.curve_name})
    return {"matches": matches}


def get_mineral_lines(conn: duckdb.DuckDBPyConnection, x_curve: str, y_curve: str) -> dict:
    def resolve_name(curve: str) -> str:
        return conn.execute("SELECT curve_name FROM curves WHERE curve_id = ?", [curve]).fetchone()[0] if is_uuid(curve) else curve
    def quantity_type(name: str) -> str | None:
        defaults = get_display_defaults(conn, name); return defaults.get("quantity_type") if defaults else None
    x_name, y_name = resolve_name(x_curve), resolve_name(y_curve); x_type, y_type = quantity_type(x_name), quantity_type(y_name)
    if not x_type or not y_type: return {"lines": []}
    lines = crossplot_templates.get_for_axes(x_type, y_type).get("lines", []); multipliers = []
    for curve, name, q_type in [(x_curve, x_name, x_type), (y_curve, y_name, y_type)]:
        row = conn.execute("SELECT MAX(max_value) FROM curves WHERE " + ("curve_id = ?" if is_uuid(curve) else "curve_name = ?"), [curve if is_uuid(curve) else name]).fetchone()
        multipliers.append(100.0 if is_porosity(q_type) and row and row[0] is not None and row[0] > 1.0 else 1.0)
    x_mult, y_mult = multipliers
    if x_mult == 1.0 and y_mult == 1.0: return {"lines": lines}
    return {"lines": [{**line, "points": [{"x": point["x"] * x_mult, "y": point["y"] * y_mult} for point in line["points"]]} for line in lines]}
