from __future__ import annotations

from typing import Any

from fastapi import APIRouter, HTTPException, Query

from services.inventory_catalog import get_asset, search_assets
from services.inventory_recommendations import get_manifest
from services.inventory_briefing import build_briefing, get_briefing
from .db import run_locked_db

router = APIRouter()


@router.get("/inventory/catalog/assets")
def inventory_assets_route(
    query: str = "", asset_kind: str = "", domain: str = "", measurement: str = "",
    limit: int = Query(default=50, ge=1, le=200),
) -> dict[str, Any]:
    return {"assets": run_locked_db(
        lambda connection: search_assets(connection, query=query, asset_kind=asset_kind,
                                          domain=domain, measurement=measurement, limit=limit))}




@router.get("/inventory/catalog/sources")
def inventory_sources_route() -> dict[str, Any]:
    def sources(connection):
        return connection.execute(
            "SELECT source_id, root_path, display_name, status, scanner_version, "
            "scan_completed_at, is_active FROM inventory_sources ORDER BY created_at DESC"
        ).fetchall()
    rows = run_locked_db(sources)
    return {"sources": [{"source_id": row[0], "root": row[1], "name": row[2],
                         "status": row[3], "scanner_version": row[4],
                         "completed_at": row[5], "is_active": row[6]} for row in rows]}


@router.get("/inventory/catalog/briefing")
def inventory_briefing_route(source_id: str | None = None) -> dict[str, Any]:
    return run_locked_db(lambda connection: build_briefing(connection, source_id=source_id, persist=True))


@router.get("/inventory/catalog/briefings/{briefing_id}")
def inventory_briefing_get_route(briefing_id: str) -> dict[str, Any]:
    briefing = run_locked_db(get_briefing, briefing_id)
    if not briefing:
        raise HTTPException(status_code=404, detail="Inventory briefing not found")
    return briefing

@router.get("/inventory/catalog/assets/{asset_id}")
def inventory_asset_route(asset_id: str) -> dict[str, Any]:
    asset = run_locked_db(get_asset, asset_id)
    if not asset:
        raise HTTPException(status_code=404, detail="Inventory asset not found")
    return {"asset": asset}


@router.get("/inventory/catalog/manifests/{manifest_id}")
def inventory_manifest_route(manifest_id: str) -> dict[str, Any]:
    manifest = run_locked_db(get_manifest, manifest_id)
    if not manifest:
        raise HTTPException(status_code=404, detail="Inventory manifest not found")
    return manifest
