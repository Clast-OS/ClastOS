"""Project-scoped catalog persistence for external archive reconnaissance."""
from __future__ import annotations

import hashlib
import json
import uuid
from pathlib import Path
from typing import Any

from database.connection_project import get_active_project
from services.archive_intake.scan import resolve_root

SCANNER_VERSION = "archive-intake-v1"
CATALOG_EXTENSIONS = {"las", "dlis", "lis", "csv", "xlsx", "xls", "parquet", "pdf", "docx", "txt"}
DIGITAL_LOG_EXTENSIONS = {"las", "dlis", "lis"}
TABULAR_EXTENSIONS = {"csv", "xlsx", "xls", "parquet", "asc"}
IMAGE_EXTENSIONS = {"tif", "tiff", "gif", "jpg", "jpeg", "png"}
SEISMIC_EXTENSIONS = {"segy", "pds"}
GEOMETRY_EXTENSIONS = {"cgm"}
PRESSURE_EXTENSIONS = {"lti", "dex"}
DOCUMENT_EXTENSIONS = {"pdf", "docx", "txt"}
ARCHIVE_EXTENSIONS = {"zip", "tar", "gz", "7z"}


def _project_id() -> str | None:
    return get_active_project().get("project_id")


def _source_id_for(conn, project_id: str | None, root: str) -> str:
    row = conn.execute(
        "SELECT source_id FROM inventory_sources WHERE project_id IS NOT DISTINCT FROM ? "
        "AND root_path = ? AND is_active = TRUE LIMIT 1",
        [project_id, root],
    ).fetchone()
    return row[0] if row else uuid.uuid4().hex


def _fingerprint(root: str) -> str:
    return hashlib.sha256(root.encode("utf-8")).hexdigest()


def _kind_and_tags(row: dict[str, Any]) -> tuple[str, list[str]]:
    extension = str(row.get("ext", "")).lower().lstrip(".")
    name = str(row.get("path", "")).lower()
    if extension in DIGITAL_LOG_EXTENSIONS:
        kind = "digital_log"
    elif extension in TABULAR_EXTENSIONS or extension in {"asc", "lti", "dex"}:
        kind = "tabular"
    elif extension in DOCUMENT_EXTENSIONS or extension == "doc":
        kind = "document"
    elif extension in ARCHIVE_EXTENSIONS:
        kind = "archive"
    elif extension in IMAGE_EXTENSIONS:
        kind = "image"
    elif extension in SEISMIC_EXTENSIONS:
        kind = "seismic"
    elif extension in GEOMETRY_EXTENSIONS:
        kind = "geometry"
    else:
        kind = "unknown"
    tags: list[str] = []
    for tag, terms in {
        "pressure": ("pressure", "pa", "hpt", "cased-hole", "drawworks"),
        "formation_tops": ("top", "tops", "formation", "zonation"),
        "core": ("core",),
        "mudlog": ("mudlog", "drilling"),
        "cpi": ("cpi", "computed", "interpretation"),
        "production": ("production", "prod", "rate"),
    }.items():
        if any(term in name for term in terms):
            tags.append(tag)
    return kind, tags


def create_or_get_source(conn, root: str) -> str:
    resolved = str(resolve_root(root))
    source_id = _source_id_for(conn, _project_id(), resolved)
    conn.execute(
        "INSERT INTO inventory_sources (source_id, project_id, root_path, display_name, "
        "status, scanner_version, source_fingerprint) VALUES (?, ?, ?, ?, ?, ?, ?) "
        "ON CONFLICT (source_id) DO UPDATE SET status = 'scanning', scanner_version = ?, "
        "source_fingerprint = ?, is_active = TRUE",
        [source_id, _project_id(), resolved, Path(resolved).name, "scanning", SCANNER_VERSION,
         _fingerprint(resolved), SCANNER_VERSION, _fingerprint(resolved)],
    )
    return source_id


def persist_scan(conn, root: str, files: list[dict[str, Any]], *, complete: bool = True) -> dict[str, Any]:
    source_id = create_or_get_source(conn, root)
    for row in files:
        relative_path = str(row["path"])
        extension = str(row.get("ext", "")).lower().lstrip(".")
        kind, tags = _kind_and_tags(row)
        conn.execute(
            "INSERT INTO inventory_assets (asset_id, source_id, relative_path, extension, "
            "size_bytes, modified_at, asset_kind, domain_tags_json, probe_status) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'not_probed') "
            "ON CONFLICT (source_id, relative_path) DO UPDATE SET extension = excluded.extension, "
            "size_bytes = excluded.size_bytes, modified_at = excluded.modified_at, "
            "asset_kind = excluded.asset_kind, domain_tags_json = excluded.domain_tags_json, "
            "probe_status = 'not_probed', is_active = TRUE",
            [uuid.uuid4().hex, source_id, relative_path, extension, row.get("size"),
             row.get("mtime"), kind, json.dumps(tags)],
        )
    status = "complete" if complete else "partial"
    conn.execute(
        "UPDATE inventory_sources SET status = ?, scan_completed_at = CURRENT_TIMESTAMP WHERE source_id = ?",
        [status, source_id],
    )
    return {"source_id": source_id, "assets": len(files), "status": status}


def persist_duplicates(conn, source_id: str, groups: list[dict[str, Any]]) -> int:
    inserted = 0
    for group in groups:
        digest = str(group.get("md5", ""))
        members = list(group.get("members", group.get("examples", [])))
        if not digest or len(members) < 2:
            continue
        group_id = hashlib.sha256(digest.encode("utf-8")).hexdigest()[:24]
        for relative_path in members:
            row = conn.execute(
                "SELECT asset_id FROM inventory_assets WHERE source_id = ? AND relative_path = ?",
                [source_id, relative_path],
            ).fetchone()
            if not row:
                continue
            conn.execute(
                "INSERT INTO inventory_duplicates (duplicate_group_id, asset_id, fingerprint, status) "
                "VALUES (?, ?, ?, 'candidate') ON CONFLICT (duplicate_group_id, asset_id) DO NOTHING",
                [group_id, row[0], digest],
            )
            inserted += 1
    return inserted


def persist_probe(conn, asset_id: str, probe: dict[str, Any]) -> dict[str, Any]:
    status = str(probe.get("status", "error"))
    conn.execute("UPDATE inventory_tables SET is_active = FALSE WHERE asset_id = ? AND is_active = TRUE", [asset_id])
    conn.execute("UPDATE inventory_documents SET is_active = FALSE WHERE asset_id = ? AND is_active = TRUE", [asset_id])
    conn.execute(
        "UPDATE inventory_assets SET probe_status = ?, probe_json = ? WHERE asset_id = ? AND is_active = TRUE",
        [status, json.dumps(probe, ensure_ascii=False, default=str), asset_id],
    )
    for table in probe.get("tables", []):
        conn.execute(
            "INSERT INTO inventory_tables (table_id, asset_id, table_name, row_estimate, "
            "columns_json, classification, key_columns_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [uuid.uuid4().hex, asset_id, table.get("table_name", "table"),
             table.get("row_estimate"), json.dumps(table.get("columns", []), default=str),
             table.get("classification"), json.dumps(table.get("key_columns", []))],
        )
    if probe.get("page_count") is not None or probe.get("pages") is not None:
        document_id = uuid.uuid4().hex
        well_candidates = list(probe.get("well_candidates", []))
        well_name = well_candidates[0] if len(well_candidates) == 1 else None
        conn.execute(
            "INSERT INTO inventory_documents (document_id, asset_id, page_count, text_chars, "
            "text_status, ocr_backend, summary_json, well_name, document_kind, evidence_status, "
            "candidates_json, staging_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [document_id, asset_id, probe.get("page_count"), probe.get("text_chars", 0),
             probe.get("text_status"), probe.get("backend"),
             json.dumps({"mentions": probe.get("mentions", []),
                         "well_candidates": well_candidates,
                         "ocr_recommended": probe.get("ocr_recommended", False)}, default=str),
             well_name, probe.get("document_kind", "report"), probe.get("evidence_status", "unreviewed"),
             json.dumps(probe.get("candidates", []), default=str),
             "ocr_required" if probe.get("ocr_recommended") else "unreviewed"],
        )
        for candidate in probe.get("candidates", []):
            conn.execute(
                "INSERT INTO inventory_document_candidates (candidate_id, document_id, asset_id, well_name, "
                "page_index, candidate_type, evidence_text, data_json, evidence_status) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [uuid.uuid4().hex, document_id, asset_id, candidate.get("well_name"),
                 candidate.get("page_index"), candidate.get("candidate_type", "document"),
                 candidate.get("evidence_text"), candidate.get("data_json", "{}"),
                 candidate.get("evidence_status", "candidate")],
            )
    return {"asset_id": asset_id, "status": status}


def search_assets(conn, *, query: str = "", asset_kind: str = "", domain: str = "",
                  measurement: str = "", limit: int = 50) -> list[dict[str, Any]]:
    clauses = ["a.is_active = TRUE", "s.is_active = TRUE"]
    args: list[Any] = []
    if query:
        clauses.append("(a.relative_path ILIKE ? OR a.extension ILIKE ? OR a.domain_tags_json ILIKE ?)")
        args.extend([f"%{query}%", f"%{query}%", f"%{query}%"])
    if asset_kind:
        clauses.append("a.asset_kind = ?")
        args.append(asset_kind)
    if domain:
        clauses.append("a.domain_tags_json ILIKE ?")
        args.append(f"%{domain}%")
    if measurement:
        clauses.append("EXISTS (SELECT 1 FROM inventory_semantics sem WHERE sem.asset_id = a.asset_id "
                       "AND sem.measurement_code = ? AND sem.is_active = TRUE)")
        args.append(measurement)
    args.append(max(1, min(int(limit), 200)))
    rows = conn.execute(
        "SELECT a.asset_id, a.source_id, s.root_path, a.relative_path, a.extension, a.size_bytes, "
        "a.modified_at, a.asset_kind, a.domain_tags_json, a.probe_status, a.probe_json "
        "FROM inventory_assets a JOIN inventory_sources s ON s.source_id = a.source_id "
        f"WHERE {' AND '.join(clauses)} ORDER BY a.relative_path LIMIT ?",
        args,
    ).fetchall()
    return [{
        "asset_id": row[0], "source_id": row[1], "root": row[2], "path": row[3],
        "extension": row[4], "size_bytes": row[5], "modified_at": row[6], "asset_kind": row[7],
        "domain_tags": json.loads(row[8] or "[]"), "probe_status": row[9],
        "probe": json.loads(row[10]) if row[10] else None,
    } for row in rows]


def get_asset(conn, asset_id: str) -> dict[str, Any] | None:
    row = conn.execute(
        "SELECT a.asset_id, a.source_id, s.root_path, a.relative_path, a.extension, a.size_bytes, "
        "a.modified_at, a.asset_kind, a.domain_tags_json, a.probe_status, a.probe_json "
        "FROM inventory_assets a JOIN inventory_sources s ON s.source_id = a.source_id "
        "WHERE a.asset_id = ? AND a.is_active = TRUE",
        [asset_id],
    ).fetchone()
    if not row:
        return None
    return {"asset_id": row[0], "source_id": row[1], "root": row[2], "path": row[3],
            "extension": row[4], "size_bytes": row[5], "modified_at": row[6], "asset_kind": row[7],
            "domain_tags": json.loads(row[8] or "[]"), "probe_status": row[9],
            "probe": json.loads(row[10]) if row[10] else None}
