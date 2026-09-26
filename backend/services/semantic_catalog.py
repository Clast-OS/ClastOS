"""Versioned semantic resolution contract for inventory assets.

PWLS/ClastOS resolution is authoritative. OSDU identifiers remain null until a
pinned OSDU reference-data catalog is explicitly installed and reviewed.
"""
from __future__ import annotations

import json
import uuid
from typing import Any

from services.measurement_resolver import resolve_column


def _pwls_for_measurement(conn, measurement: str | None) -> dict[str, Any]:
    if not measurement:
        return {"pwls_name": None, "pwls_guid": None, "canonical_unit": None}
    row = conn.execute(
        "SELECT pwls_name, pwls_guid, canonical_unit FROM measurement_pwls_map WHERE internal_code = ?",
        [measurement],
    ).fetchone()
    return {"pwls_name": row[0], "pwls_guid": row[1], "canonical_unit": row[2]} if row else {
        "pwls_name": None, "pwls_guid": None, "canonical_unit": None,
    }



def _crosswalk(conn, measurement: str | None) -> dict[str, Any]:
    if not measurement:
        return {"status": "unresolved", "source": None, "version": None,
                "business_value_srn": None, "family_srn": None,
                "main_family_srn": None, "type_srn": None}
    row = conn.execute(
        "SELECT c.mapping_status, c.osdu_business_value_srn, c.osdu_family_srn, "
        "c.osdu_main_family_srn, c.osdu_type_srn, s.name, s.version "
        "FROM semantic_crosswalk c JOIN semantic_sources s ON s.source_id = c.source_id "
        "WHERE c.measurement_code = ? AND c.is_active = TRUE AND s.is_active = TRUE "
        "ORDER BY CASE c.mapping_status WHEN 'verified' THEN 0 ELSE 1 END, c.created_at DESC LIMIT 1",
        [measurement],
    ).fetchone()
    if not row:
        return {"status": "source_missing", "source": None, "version": None,
                "business_value_srn": None, "family_srn": None,
                "main_family_srn": None, "type_srn": None}
    return {"status": row[0], "business_value_srn": row[1], "family_srn": row[2],
            "main_family_srn": row[3], "type_srn": row[4], "source": row[5], "version": row[6]}

def resolve_semantic(conn, source_name: str, *, dataset_type: str | None = None,
                     lab_vendor: str | None = None, description: str | None = None,
                     unit: str | None = None) -> dict[str, Any]:
    resolved = resolve_column(conn, source_name, dataset_type=dataset_type,
                              lab_vendor=lab_vendor, description=description, unit=unit)
    measurement = resolved.get("measurement")
    pwls = _pwls_for_measurement(conn, measurement)
    crosswalk = _crosswalk(conn, measurement)
    has_pwls = bool(measurement)
    status = crosswalk["status"] if measurement else "unresolved"
    if has_pwls and status == "source_missing":
        status = "pwls_resolved_osdu_source_missing"
    return {
        "source_name": source_name,
        "measurement": measurement,
        "pwls_name": resolved.get("pwls_name") or pwls["pwls_name"],
        "pwls_guid": resolved.get("pwls_guid") or pwls["pwls_guid"],
        "canonical_unit": resolved.get("canonical_unit") or pwls["canonical_unit"],
        "resolved_via": resolved.get("resolved_via", "unresolved"),
        "confidence": resolved.get("confidence", 0.0),
        "mapping_status": status,
        "osdu": {
            "status": crosswalk["status"],
            "business_value_srn": crosswalk["business_value_srn"],
            "family_srn": crosswalk["family_srn"],
            "main_family_srn": crosswalk["main_family_srn"],
            "type_srn": crosswalk["type_srn"],
            "source": crosswalk["source"],
            "version": crosswalk["version"],
        },
    }


def persist_named_semantics(conn, asset_id: str, source_names: list[str], *,
                            dataset_type: str | None = None, depth_from: float | None = None,
                            depth_to: float | None = None, depth_unit: str | None = None,
                            valid_pct: float | None = None,
                            column_meta: dict[str, dict[str, Any]] | None = None) -> list[dict[str, Any]]:
    rows = []
    conn.execute("UPDATE inventory_semantics SET is_active = FALSE WHERE asset_id = ? AND is_active = TRUE", [asset_id])
    for source_name in dict.fromkeys(name for name in source_names if name):
        meta = (column_meta or {}).get(source_name, {}) if column_meta else {}
        semantic = resolve_semantic(conn, source_name, dataset_type=dataset_type,
                                    description=meta.get("description"),
                                    unit=meta.get("unit"))
        conn.execute(
            "INSERT INTO inventory_semantics (semantic_id, asset_id, source_name, "
            "measurement_code, pwls_name, pwls_guid, canonical_unit, "
            "osdu_business_value_srn, osdu_family_srn, osdu_main_family_srn, osdu_type_srn, "
            "mapping_status, mapping_method, evidence_json, depth_from, depth_to, depth_unit, valid_pct) VALUES "
            "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [uuid.uuid4().hex, asset_id, source_name, semantic["measurement"],
             semantic["pwls_name"], semantic["pwls_guid"], semantic["canonical_unit"],
             semantic["osdu"]["business_value_srn"], semantic["osdu"]["family_srn"],
             semantic["osdu"]["main_family_srn"], semantic["osdu"]["type_srn"],
             semantic["mapping_status"], semantic["resolved_via"],
             json.dumps(semantic, ensure_ascii=False, default=str), depth_from, depth_to,
             depth_unit, valid_pct],
        )
        rows.append(semantic)
    return rows


def persist_table_semantics(conn, asset_id: str, tables: list[dict[str, Any]],
                            *, dataset_type: str | None = None) -> list[dict[str, Any]]:
    names = [column.get("name") for table in tables for column in table.get("columns", [])]
    meta = {column.get("name"): {"description": column.get("description"), "unit": column.get("unit")}
            for table in tables for column in table.get("columns", [])
            if column.get("name") and (column.get("description") or column.get("unit"))}
    return persist_named_semantics(conn, asset_id, names, dataset_type=dataset_type,
                                   column_meta=meta or None)
