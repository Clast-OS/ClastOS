"""User-facing pre-load briefing with well, duplicate, and document evidence."""
from __future__ import annotations

import json
import uuid
from collections import Counter
from typing import Any
from database.connection_project import get_active_project
from services.digital_log_inventory import resolve_well


def _well(header_well: str | None, rel_path: str | None = None) -> str:
    if rel_path:
        return resolve_well(header_well, rel_path)
    from services.digital_log_inventory import detect_well
    return detect_well(header_well)


def _has(measurements: set[str], *names: str) -> bool:
    return any(name in measurements for name in names)


def _coverage_status(measurements: set[str], has_logs: bool, has_errors: bool) -> str:
    if has_errors:
        return "needs_review"
    if not has_logs:
        return "reference_only"
    if measurements:
        return "measurement_coverage_present"
    return "measurement_coverage_unresolved"


def _load_asset(conn, row) -> dict[str, Any]:
    asset_id, source_id, root, path, extension, size, kind, tags, probe_status, probe_json = row
    probe = json.loads(probe_json) if probe_json else {}
    semantics = conn.execute(
        "SELECT source_name, measurement_code, pwls_name, canonical_unit, depth_from, depth_to, "
        "depth_unit, valid_pct, osdu_main_family_srn, mapping_status "
        "FROM inventory_semantics WHERE asset_id = ? AND is_active = TRUE ORDER BY source_name",
        [asset_id],
    ).fetchall()
    documents = conn.execute(
        "SELECT well_name, document_kind, evidence_status, staging_status, candidates_json "
        "FROM inventory_documents WHERE asset_id = ? AND is_active = TRUE",
        [asset_id],
    ).fetchall()
    tables = conn.execute(
        "SELECT table_name, classification, row_estimate, columns_json, key_columns_json "
        "FROM inventory_tables WHERE asset_id = ? AND is_active = TRUE",
        [asset_id],
    ).fetchall()
    duplicate = conn.execute(
        "SELECT duplicate_group_id, status FROM inventory_duplicates WHERE asset_id = ? AND is_active = TRUE LIMIT 1",
        [asset_id],
    ).fetchone()
    measurements = {row[1] for row in semantics if row[1]}
    unmapped = {row[0] for row in semantics if not row[1]}
    well_name = probe.get("well") or next((row[0] for row in documents if row[0]), None)
    if not well_name and kind == "digital_log":
        well_name = path
    well_name = _well(well_name, path)
    errors = 1 if probe.get("error") else 0
    return {
        "asset_id": asset_id, "source_id": source_id, "root": root, "path": path,
        "extension": extension, "size_bytes": size, "asset_kind": kind,
        "domain_tags": json.loads(tags or "[]"), "probe_status": probe_status,
        "well": well_name, "error": probe.get("error"), "measurements": sorted(measurements),
        "unmapped_mnemonics": sorted(unmapped),
        "semantic_rows": [dict(zip(("source_name", "measurement", "pwls_name", "unit", "depth_from", "depth_to", "depth_unit", "valid_pct", "osdu_main_family", "mapping_status"), row)) for row in semantics],
        "documents": [{"well": row[0], "kind": row[1], "evidence_status": row[2], "staging_status": row[3], "candidate_count": len(json.loads(row[4] or "[]"))} for row in documents],
        "tables": [{"name": row[0], "classification": row[1], "row_estimate": row[2], "columns": json.loads(row[3] or "[]"), "key_columns": json.loads(row[4] or "[]")} for row in tables],
        "duplicate_group": duplicate[0] if duplicate else None,
        "duplicate_status": duplicate[1] if duplicate else None,
    }


def _well_card(well: str, assets: list[dict[str, Any]]) -> dict[str, Any]:
    measurements = {measurement for asset in assets for measurement in asset["measurements"]}
    logs = [asset for asset in assets if asset["asset_kind"] == "digital_log"]
    errors = sum(1 for asset in assets if asset.get("error"))
    coverage_status = _coverage_status(measurements, bool(logs), errors > 0)
    depths = [semantic for asset in logs for semantic in asset["semantic_rows"]
              if semantic.get("depth_from") is not None and semantic.get("depth_to") is not None]
    return {
        "well": well,
        "coverage_status": coverage_status,
        "asset_counts": dict(Counter(asset["asset_kind"] for asset in assets)),
        "measurements": sorted(measurements),
        "unmapped_mnemonics": sorted({name for asset in assets for name in asset["unmapped_mnemonics"]}),
        "las_files": len(logs),
        "dlis_lis_files": sum(asset["extension"] in {"dlis", "lis"} for asset in assets),
        "document_files": sum(asset["asset_kind"] == "document" for asset in assets),
        "table_files": sum(asset["asset_kind"] == "tabular" for asset in assets),
        "error_files": errors,
        "duplicate_assets": sum(bool(asset["duplicate_group"]) for asset in assets),
        "depth_from": min((row["depth_from"] for row in depths), default=None),
        "depth_to": max((row["depth_to"] for row in depths), default=None),
        "depth_unit": next((row["depth_unit"] for row in depths if row.get("depth_unit")), None),
        "assets": [{"path": asset["path"], "kind": asset["asset_kind"], "measurements": asset["measurements"], "duplicate_group": asset["duplicate_group"], "error": asset["error"]} for asset in assets],
        "document_evidence": [document for asset in assets for document in asset["documents"]],
    }


def build_briefing(conn, *, source_id: str | None = None, persist: bool = False) -> dict[str, Any]:
    clause = "AND a.source_id = ?" if source_id else ""
    args = [source_id] if source_id else []
    rows = conn.execute(
        "SELECT a.asset_id, a.source_id, s.root_path, a.relative_path, a.extension, a.size_bytes, "
        "a.asset_kind, a.domain_tags_json, a.probe_status, a.probe_json "
        "FROM inventory_assets a JOIN inventory_sources s ON s.source_id = a.source_id "
        f"WHERE a.is_active = TRUE AND s.is_active = TRUE {clause} ORDER BY a.relative_path",
        args,
    ).fetchall()
    assets = [_load_asset(conn, row) for row in rows]
    by_well: dict[str, list[dict[str, Any]]] = {}
    for asset in assets:
        by_well.setdefault(asset["well"], []).append(asset)
    wells = [_well_card(well, items) for well, items in sorted(by_well.items())]
    coverage = Counter(card["coverage_status"] for card in wells)
    duplicate_groups = {asset["duplicate_group"] for asset in assets if asset["duplicate_group"]}
    document_candidates = sum(document["candidate_count"] for card in wells for document in card["document_evidence"])
    briefing = {
        "status": "complete", "source_id": source_id, "asset_count": len(assets),
        "well_count": len(wells), "coverage": dict(coverage),
        "duplicate_group_count": len(duplicate_groups), "document_candidate_count": document_candidates,
        "wells": wells,
        "recommended_flow": ["review briefing", "resolve review files", "stage assets", "approve active load"],
        "load_plan_created": False,
    }
    if persist:
        briefing_id = uuid.uuid4().hex
        conn.execute(
            "INSERT INTO inventory_briefings (briefing_id, project_id, source_id, status, briefing_json) "
            "VALUES (?, ?, ?, 'complete', ?)",
            [briefing_id, get_active_project().get("project_id"), source_id,
             json.dumps(briefing, ensure_ascii=False, default=str)],
        )
        briefing["briefing_id"] = briefing_id
    return briefing


def get_briefing(conn, briefing_id: str) -> dict[str, Any] | None:
    row = conn.execute(
        "SELECT briefing_id, source_id, status, briefing_json FROM inventory_briefings "
        "WHERE briefing_id = ? AND is_active = TRUE", [briefing_id]
    ).fetchone()
    return {"briefing_id": row[0], "source_id": row[1], "status": row[2], "briefing": json.loads(row[3])} if row else None
