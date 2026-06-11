from __future__ import annotations

import re
from typing import Any, Optional

import duckdb

from .crossplot_types import CurveMatch
from .crossplot_utils import is_uuid

_SUFFIX_VARIANT_PATTERN = r"([_-]?\d+)$"


def _normalized_curve_sql(expr: str) -> str:
    return f"UPPER(regexp_replace(COALESCE({expr}, ''), '{_SUFFIX_VARIANT_PATTERN}', ''))"


def alias_join_condition(curve_alias: str = "c") -> str:
    curve_name = f"{curve_alias}.curve_name"
    original_name = f"{curve_alias}.curve_name_original"
    normalized_curve_name = _normalized_curve_sql(curve_name)
    normalized_original_name = _normalized_curve_sql(original_name)
    return (
        f"UPPER({curve_name})=UPPER(a.standard_mnemonic) OR "
        f"UPPER({curve_name})=UPPER(a.original_name) OR "
        f"UPPER({curve_name})=UPPER(a.mnemonic) OR "
        f"UPPER(COALESCE({original_name},''))=UPPER(a.standard_mnemonic) OR "
        f"UPPER(COALESCE({original_name},''))=UPPER(a.original_name) OR "
        f"UPPER(COALESCE({original_name},''))=UPPER(a.mnemonic) OR "
        f"{normalized_curve_name}=UPPER(a.standard_mnemonic) OR "
        f"{normalized_curve_name}=UPPER(a.original_name) OR "
        f"{normalized_curve_name}=UPPER(a.mnemonic) OR "
        f"{normalized_original_name}=UPPER(a.standard_mnemonic) OR "
        f"{normalized_original_name}=UPPER(a.original_name) OR "
        f"{normalized_original_name}=UPPER(a.mnemonic)"
    )


def _normalized_term(term: str) -> str:
    return re.sub(_SUFFIX_VARIANT_PATTERN, "", term.strip().upper())


def measurement_match_sql(curve_alias: str = "c") -> str:
    return f"UPPER(COALESCE(NULLIF({curve_alias}.measurement, ''), COALESCE(a.quantity_type, pp.quantity_type), '')) = UPPER(?)"


def _dataset_sql(dataset_ids: list[str]) -> tuple[str, list[Any]]:
    if not dataset_ids:
        return "", []
    return f" AND c.dataset_id IN ({','.join(['?'] * len(dataset_ids))})", dataset_ids


def query_curve_matches(conn: duckdb.DuckDBPyConnection, well_id: str, dataset_ids: list[str], condition_sql: str, params: list[Any], resolved_via: str) -> list[CurveMatch]:
    dataset_sql, dataset_params = _dataset_sql(dataset_ids)
    sql = f"""SELECT DISTINCT c.curve_id,c.curve_name,c.curve_name_original,c.unit,c.point_count,c.dataset_id,a.pwls_property_id,pp.property_name,COALESCE(a.quantity_type,pp.quantity_type) FROM curves c JOIN datasets d ON d.dataset_id=c.dataset_id LEFT JOIN aliases a ON ({alias_join_condition('c')}) LEFT JOIN pwls_properties pp ON pp.property_id=a.pwls_property_id WHERE c.well_id=? AND c.is_active=TRUE AND d.is_active=TRUE {dataset_sql} AND ({condition_sql}) ORDER BY c.point_count DESC"""
    rows = conn.execute(sql, [well_id, *dataset_params, *params]).fetchall()
    matches: list[CurveMatch] = []
    for row in rows:
        if any(match.curve_id == row[0] for match in matches):
            continue
        matches.append(CurveMatch(str(row[0]), row[1], row[2], row[3], int(row[4]), row[5], row[6], row[7], row[8], resolved_via))
    return matches


def resolve_curve_for_well(conn: duckdb.DuckDBPyConnection, well_id: str, term: str, dataset_ids: list[str]) -> tuple[Optional[CurveMatch], list[CurveMatch]]:
    if is_uuid(term):
        matches = query_curve_matches(conn, well_id, dataset_ids, "c.curve_id = ?", [term], "curve_id")
        return (matches[0] if matches else None, matches)
    normalized_term = _normalized_term(term)
    steps = [
        ("UPPER(c.curve_name)=UPPER(?)", [term], "exact_match"),
        ("UPPER(COALESCE(c.curve_name_original,''))=UPPER(?)", [term], "original_match"),
        (f"{_normalized_curve_sql('c.curve_name')} = ?", [normalized_term], "normalized_match"),
        (f"{_normalized_curve_sql('c.curve_name_original')} = ?", [normalized_term], "normalized_original_match"),
        ("(UPPER(COALESCE(a.original_name,''))=UPPER(?) OR UPPER(COALESCE(a.standard_mnemonic,''))=UPPER(?) OR UPPER(COALESCE(a.mnemonic,''))=UPPER(?))", [term, term, term], "alias"),
        (measurement_match_sql("c"), [term], "measurement"),
        ("pp.property_name ILIKE ?", [f"%{term}%"], "pwls_property"),
    ]
    for condition_sql, params, resolved_via in steps:
        matches = query_curve_matches(conn, well_id, dataset_ids, condition_sql, params, resolved_via)
        if matches:
            return matches[0], matches
    return None, []


def resolve_term_matches(conn: duckdb.DuckDBPyConnection, well_id: str, term: str, dataset_ids: list[str]) -> list[CurveMatch]:
    if not term:
        return query_curve_matches(conn, well_id, dataset_ids, "1=1", [], "all_curves")[:50]
    if is_uuid(term):
        return query_curve_matches(conn, well_id, dataset_ids, "c.curve_id = ?", [term], "curve_id")
    matches: list[CurveMatch] = []
    normalized_term = _normalized_term(term)
    steps = [
        ("UPPER(c.curve_name)=UPPER(?)", [term], "exact_match"),
        ("UPPER(COALESCE(c.curve_name_original,''))=UPPER(?)", [term], "original_match"),
        (f"{_normalized_curve_sql('c.curve_name')} = ?", [normalized_term], "normalized_match"),
        (f"{_normalized_curve_sql('c.curve_name_original')} = ?", [normalized_term], "normalized_original_match"),
        ("(UPPER(COALESCE(a.original_name,''))=UPPER(?) OR UPPER(COALESCE(a.standard_mnemonic,''))=UPPER(?) OR UPPER(COALESCE(a.mnemonic,''))=UPPER(?))", [term, term, term], "alias"),
        (measurement_match_sql("c"), [term], "measurement"),
        ("pp.property_name ILIKE ?", [f"%{term}%"], "pwls_property"),
    ]
    for condition_sql, params, resolved_via in steps:
        step_matches = query_curve_matches(conn, well_id, dataset_ids, condition_sql, params, resolved_via)
        for match in step_matches:
            if any(item.curve_id == match.curve_id for item in matches):
                continue
            matches.append(match)
    return matches


def resolve_curve_by_measurement_for_well(
    conn: duckdb.DuckDBPyConnection,
    well_id: str,
    measurement: str,
    dataset_ids: list[str],
) -> tuple[Optional[CurveMatch], list[CurveMatch]]:
    matches = query_curve_matches(conn, well_id, dataset_ids, measurement_match_sql("c"), [measurement], "measurement")
    return (matches[0] if matches else None, matches)
