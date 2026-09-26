"""Evidence-backed inventory recommendations and proposed load manifests."""
from __future__ import annotations

import json
import uuid
from typing import Any

from services.inventory_catalog import search_assets
from services.inventory_briefing import build_briefing


def _priority(asset: dict[str, Any]) -> tuple[str, str]:
    if asset["asset_kind"] == "digital_log":
        return "P1", "analyze_and_load"
    if asset["asset_kind"] == "tabular":
        return "P2", "review_schema_then_load"
    if asset["asset_kind"] == "document":
        return "P2", "link_as_reference"
    return "P3", "review"


def _already_vaulted(conn, asset: dict[str, Any]) -> bool:
    row = conn.execute(
        "SELECT 1 FROM vault_files WHERE file_name = ? LIMIT 1",
        [asset["path"].rsplit("/", 1)[-1]],
    ).fetchone()
    return bool(row)


def build_load_plan(conn, *, query: str = "", asset_kind: str = "", domain: str = "",
                    measurement: str = "", limit: int = 50) -> dict[str, Any]:
    assets = search_assets(conn, query=query, asset_kind=asset_kind, domain=domain,
                           measurement=measurement, limit=limit)
    proposed = []
    for asset in assets:
        priority, action = _priority(asset)
        proposed.append({
            "asset_id": asset["asset_id"],
            "path": asset["path"],
            "asset_kind": asset["asset_kind"],
            "domain_tags": asset["domain_tags"],
            "priority": priority,
            "recommended_action": action,
            "probe_status": asset["probe_status"],
            "already_in_vault": _already_vaulted(conn, asset),
            "evidence": {"path_match": True, "domain_tags": asset["domain_tags"],
                         "probe_status": asset["probe_status"]},
        })
    source_ids = sorted({asset["source_id"] for asset in assets})
    source_id = source_ids[0] if len(source_ids) == 1 else None
    briefing = build_briefing(conn, source_id=source_id, persist=False)
    return {
        "status": "proposed",
        "source_ids": source_ids,
        "query": {"text": query, "asset_kind": asset_kind, "domain": domain, "measurement": measurement},
        "briefing": {
            "well_count": briefing["well_count"],
            "coverage": briefing["coverage"],
            "duplicate_group_count": briefing["duplicate_group_count"],
            "document_candidate_count": briefing["document_candidate_count"],
        },
        "assets": proposed,
        "warnings": ["This is a proposal only; no source data or project records were written."],
    }


def persist_manifest(conn, plan: dict[str, Any], *, project_id: str | None = None,
                     source_id: str | None = None) -> dict[str, Any]:
    manifest_id = uuid.uuid4().hex
    conn.execute(
        "INSERT INTO inventory_manifests (manifest_id, project_id, source_id, status, manifest_json) "
        "VALUES (?, ?, ?, ?, ?)",
        [manifest_id, project_id, source_id, plan.get("status", "proposed"),
         json.dumps(plan, ensure_ascii=False, default=str)],
    )
    return {"manifest_id": manifest_id, **plan}


def get_manifest(conn, manifest_id: str) -> dict[str, Any] | None:
    row = conn.execute(
        "SELECT manifest_id, project_id, source_id, status, manifest_json "
        "FROM inventory_manifests WHERE manifest_id = ? AND is_active = TRUE",
        [manifest_id],
    ).fetchone()
    if not row:
        return None
    return {"manifest_id": row[0], "project_id": row[1], "source_id": row[2],
            "status": row[3], "plan": json.loads(row[4])}
