from uuid import uuid4

import duckdb

from .crossplot_types import FilterMeta


def formation_ranges(conn: duckdb.DuckDBPyConnection, well_id: str, names: list[str]) -> list[tuple[float, float]]:
    if not names:
        return []
    rows = conn.execute("SELECT formation_name, top_depth_md, base_depth_md FROM formation_tops WHERE well_id = ? AND is_active = TRUE ORDER BY top_depth_md", [well_id]).fetchall()
    ranges: list[tuple[float, float]] = []
    for index, row in enumerate(rows):
        if row[0] not in names:
            continue
        base = row[2] if row[2] is not None else (rows[index + 1][1] if index + 1 < len(rows) else None)
        if base is not None:
            ranges.append((float(row[1]), float(base)))
    return ranges


def build_filter_expression(filter_obj: dict, well_id: str, conn: duckdb.DuckDBPyConnection, select_parts: list[str], select_params: list[object], joins: list[str], join_params: list[object]) -> FilterMeta:
    filter_id = filter_obj.get("filterId") or str(uuid4())
    safe_id = "".join(char if char.isalnum() or char == "_" else "_" for char in filter_id)
    logic, inverted, filter_type = filter_obj.get("logic", "AND").upper(), bool(filter_obj.get("inverted", False)), filter_obj.get("type")
    if not filter_obj.get("enabled", True):
        return FilterMeta(filter_id, logic, inverted, None, False, None)
    if filter_type == "well":
        well_ids = filter_obj.get("wellIds", [])
        return FilterMeta(filter_id, logic, inverted, None, True, well_id in well_ids if well_ids else True)
    if filter_type == "depth_range" and filter_obj.get("depthFrom") is not None and filter_obj.get("depthTo") is not None:
        select_parts.append(f"(cd_x.depth BETWEEN ? AND ?) AS pass_{safe_id}"); select_params.extend([filter_obj["depthFrom"], filter_obj["depthTo"]]); return FilterMeta(filter_id, logic, inverted, f"pass_{safe_id}", True, None)
    if filter_type == "formation":
        ranges = formation_ranges(conn, well_id, filter_obj.get("formationNames", []))
        if ranges:
            select_parts.append(f"({' OR '.join(['(cd_x.depth BETWEEN ? AND ?)'] * len(ranges))}) AS pass_{safe_id}")
            for start, stop in ranges: select_params.extend([start, stop])
            return FilterMeta(filter_id, logic, inverted, f"pass_{safe_id}", True, None)
    if filter_type in {"cluster", "curve_expression"}:
        curve_id = filter_obj.get("clusterCurveId") or filter_obj.get("expressionCurveId") or filter_obj.get("curveId")
        if not curve_id: return FilterMeta(filter_id, logic, inverted, None, False, None)
        alias = f"{'cluster' if filter_type == 'cluster' else 'expr'}_{safe_id}"; joins.append(f"LEFT JOIN curve_data {alias} ON {alias}.curve_id = ? AND {alias}.depth = cd_x.depth"); join_params.append(curve_id)
        if filter_type == "cluster" and filter_obj.get("clusterIds"):
            ids = filter_obj["clusterIds"]; select_parts.append(f"({alias}.quality_flag < 3 AND {alias}.value IS NOT NULL AND ROUND({alias}.value) IN ({','.join(['?'] * len(ids))})) AS pass_{safe_id}"); select_params.extend(ids); return FilterMeta(filter_id, logic, inverted, f"pass_{safe_id}", True, None)
        conditions, clauses = filter_obj.get("conditions", []), []
        for index, condition in enumerate(conditions):
            if condition.get("operator") == "between" and condition.get("value2") is not None:
                clauses.append(f"{'' if index == 0 else condition.get('logic', 'AND').upper() + ' '}{alias}.value BETWEEN ? AND ?"); select_params.extend([condition["value"], condition["value2"]])
            elif condition.get("operator") and condition.get("value") is not None:
                clauses.append(f"{'' if index == 0 else condition.get('logic', 'AND').upper() + ' '}{alias}.value {condition['operator']} ?"); select_params.append(condition["value"])
        if clauses: select_parts.append(f"({alias}.quality_flag < 3 AND {alias}.value IS NOT NULL AND ({' '.join(clauses)})) AS pass_{safe_id}"); return FilterMeta(filter_id, logic, inverted, f"pass_{safe_id}", True, None)
    return FilterMeta(filter_id, logic, inverted, None, False, None)
