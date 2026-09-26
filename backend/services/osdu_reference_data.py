"""Pinned OSDU reference-value import and reviewed semantic crosswalk seeding."""
from __future__ import annotations

import hashlib
import json
import urllib.request
from pathlib import Path
from typing import Any

OSDU_SOURCE_ID = "osdu-data-definitions-m27-99f8fc88"
OSDU_VERSION = "M27.0 / v0.30.0"
OSDU_COMMIT = "99f8fc88d8ad838b5738ac5ad92ac643538b5766"
OSDU_BASE = (
    "https://community.opengroup.org/osdu/data/data-definitions/-/raw/"
    f"{OSDU_COMMIT}/ReferenceValues/Manifests/reference-data/LOCAL/"
)
OSDU_LICENSE = "Apache-2.0"
MANIFESTS = (
    "LogCurveBusinessValue",
    "LogCurveFamily",
    "LogCurveMainFamily",
    "LogCurveType",
    "PPFGCurveFamily",
    "PPFGCurveMainFamily",
    "PPFGCurveMnemonic",
)
# Only mappings whose broad OSDU main family is unambiguous are seeded.
REVIEWED_MAIN_FAMILIES = {
    "bulk_density": "Density",
    "gamma_ray": "Gamma Ray",
    "sonic_dt": "Acoustic",
    "sonic_dts": "Acoustic",
    "caliper": "Borehole Properties",
    "bit_size": "Borehole Properties",
    "resistivity_deep": "Resistivity",
    "porosity": "Porosity",
}
AMBIGUOUS_MAIN_FAMILIES = {
    "neutron_porosity": ["Neutron", "Porosity"],
}


def _read_manifest(kind: str, cache_dir: Path) -> tuple[list[dict[str, Any]], bytes, str]:
    cache_dir.mkdir(parents=True, exist_ok=True)
    filename = f"{kind}.1.json"
    target = cache_dir / filename
    if not target.exists():
        with urllib.request.urlopen(OSDU_BASE + filename, timeout=120) as response:
            target.write_bytes(response.read())
    raw = target.read_bytes()
    return json.loads(raw).get("ReferenceData", []), raw, filename


def _value_id(source_id: str, kind: str, code: str, template_id: str) -> str:
    return hashlib.sha256(f"{source_id}|{kind}|{code}|{template_id}".encode()).hexdigest()[:32]


def _resolved_id(template_id: str | None, namespace: str | None) -> str | None:
    if not template_id or not namespace:
        return None
    return template_id.replace("{{NAMESPACE}}", namespace)


def _measurement_row(conn, measurement: str) -> dict[str, Any]:
    row = conn.execute(
        "SELECT pwls_name, pwls_guid, canonical_unit FROM measurement_pwls_map WHERE internal_code = ?",
        [measurement],
    ).fetchone()
    return {"pwls_name": row[0], "pwls_guid": row[1], "canonical_unit": row[2]} if row else {
        "pwls_name": None, "pwls_guid": None, "canonical_unit": None,
    }


def _upsert_crosswalk(conn, source_id: str, records_by_kind: dict[str, list[dict[str, Any]]],
                      namespace: str | None) -> int:
    main_records = {str(record.get("data", {}).get("Name", "")).strip().lower(): record
                    for record in records_by_kind.get("LogCurveMainFamily", [])}
    measurements = set(REVIEWED_MAIN_FAMILIES) | set(AMBIGUOUS_MAIN_FAMILIES)
    for measurement in sorted(measurements):
        pwls = _measurement_row(conn, measurement)
        if measurement in REVIEWED_MAIN_FAMILIES:
            record = main_records.get(REVIEWED_MAIN_FAMILIES[measurement].lower())
            status = "template_only" if record and not namespace else "verified" if record else "unmapped"
            main_id = (record.get("id") if record and not namespace
                       else _resolved_id(record.get("id") if record else None, namespace))
            evidence = {"osdu_kind": "LogCurveMainFamily", "name": REVIEWED_MAIN_FAMILIES[measurement]}
        else:
            status = "ambiguous"
            main_id = None
            evidence = {"osdu_kind": "LogCurveMainFamily",
                        "candidates": AMBIGUOUS_MAIN_FAMILIES[measurement]}
        conn.execute(
            "INSERT INTO semantic_crosswalk (crosswalk_id, source_id, measurement_code, pwls_name, "
            "pwls_guid, canonical_unit, osdu_business_value_srn, osdu_family_srn, "
            "osdu_main_family_srn, osdu_type_srn, mapping_status, mapping_method, evidence_json) "
            "VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, NULL, ?, ?, ?) "
            "ON CONFLICT (source_id, measurement_code) DO UPDATE SET pwls_name = excluded.pwls_name, "
            "pwls_guid = excluded.pwls_guid, canonical_unit = excluded.canonical_unit, "
            "osdu_main_family_srn = excluded.osdu_main_family_srn, mapping_status = excluded.mapping_status, "
            "mapping_method = excluded.mapping_method, evidence_json = excluded.evidence_json, is_active = TRUE",
            [hashlib.sha256(f"{source_id}|{measurement}".encode()).hexdigest()[:32], source_id,
             measurement, pwls["pwls_name"], pwls["pwls_guid"], pwls["canonical_unit"], main_id,
             status, "reviewed_pwls_to_osdu_main_family", json.dumps(evidence)],
        )
    return len(measurements)


def sync_osdu_m27(conn, *, cache_dir: str | Path, namespace: str | None = None) -> dict[str, Any]:
    """Download, hash, import, and crosswalk the pinned OSDU manifests."""
    cache = Path(cache_dir)
    records_by_kind: dict[str, list[dict[str, Any]]] = {}
    checksums = []
    imported = 0
    conn.execute("DELETE FROM osdu_reference_values WHERE source_id = ?", [OSDU_SOURCE_ID])
    insert_sql = (
        "INSERT INTO osdu_reference_values (value_id, source_id, kind, code, name, description, "
        "template_id, resolved_id, raw_json, source_file, source_commit) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    )
    for kind in MANIFESTS:
        records, raw, filename = _read_manifest(kind, cache)
        records_by_kind[kind] = records
        checksums.append(hashlib.sha256(raw).hexdigest())
        batch = []
        for record in records:
            data = record.get("data", {})
            code = str(data.get("Code") or data.get("Name") or record.get("id"))
            template_id = record.get("id")
            batch.append([
                _value_id(OSDU_SOURCE_ID, kind, code, template_id or code), OSDU_SOURCE_ID,
                kind, code, data.get("Name"), data.get("Description"), template_id,
                _resolved_id(template_id, namespace), json.dumps(record, ensure_ascii=False),
                filename, OSDU_COMMIT,
            ])
        if batch:
            conn.executemany(insert_sql, batch)
        imported += len(batch)
    combined = hashlib.sha256("".join(checksums).encode()).hexdigest()
    conn.execute(
        "INSERT INTO semantic_sources (source_id, source_type, name, version, uri, checksum, license_text, status) "
        "VALUES (?, 'osdu_reference_values', 'OSDU Data Definitions', ?, ?, ?, ?, 'pinned') "
        "ON CONFLICT (source_id) DO UPDATE SET version = excluded.version, uri = excluded.uri, "
        "checksum = excluded.checksum, license_text = excluded.license_text, status = 'pinned', is_active = TRUE",
        [OSDU_SOURCE_ID, OSDU_VERSION,
         f"https://community.opengroup.org/osdu/data/data-definitions/-/blob/{OSDU_COMMIT}/ReferenceValues/Manifests/README.md",
         combined, OSDU_LICENSE],
    )
    crosswalk_count = _upsert_crosswalk(conn, OSDU_SOURCE_ID, records_by_kind, namespace)
    return {"source_id": OSDU_SOURCE_ID, "version": OSDU_VERSION, "commit": OSDU_COMMIT,
            "manifests": len(MANIFESTS), "values_imported": imported, "crosswalk_rows": crosswalk_count,
            "namespace": namespace, "status": "template_only" if not namespace else "instantiated"}
