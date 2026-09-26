"""Per-well measurement availability matrix.

For each well, answers deterministically: which ClastOS/PWLS measurements can
be loaded, from which files and formats, over which depth spans, and which
source mnemonics did not resolve. Built from persisted ``inventory_semantics``
rows only — no LLM, no user-prompt inference — so the matrix reflects what the
archive actually contains.
"""
from __future__ import annotations

import json
from collections import Counter, defaultdict
from typing import Any

from services.digital_log_inventory import resolve_well

DIGITAL_LOG_EXTS = ("las", "dlis", "lis")


def _spans(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Depth envelopes per axis unit (units are not comparable across frames)."""
    per_unit: dict[str, list[float | None]] = {}
    for row in rows:
        unit = row["depth_unit"] or "unknown"
        lo, hi = per_unit.setdefault(unit, [None, None])
        if row["depth_from"] is not None:
            lo = row["depth_from"] if lo is None else min(lo, row["depth_from"])
        if row["depth_to"] is not None:
            hi = row["depth_to"] if hi is None else max(hi, row["depth_to"])
    return [
        {"unit": unit, "from": bounds[0], "to": bounds[1]}
        for unit, bounds in sorted(per_unit.items())
    ]


def build_measurement_matrix(conn, *, source_id: str | None = None) -> dict[str, Any]:
    """Build the per-well measurement availability matrix from the catalog.

    Only digital-log curves (LAS/DLIS/LIS) feed the matrix: tabular
    (CSV/XLSX) column semantics live in the same table but are not loadable
    curves, have no depth spans, and are excluded here rather than mixed in.
    """
    clause = "AND a.source_id = ?" if source_id else ""
    args = [source_id] if source_id else []
    exts = ", ".join(f"'{e}'" for e in DIGITAL_LOG_EXTS)
    rows = conn.execute(
        "SELECT a.relative_path, a.extension, a.probe_status, a.probe_json, "
        "s.source_name, s.measurement_code, s.pwls_name, s.canonical_unit, "
        "s.depth_from, s.depth_to, s.depth_unit, s.mapping_status, s.evidence_json "
        "FROM inventory_semantics s "
        "JOIN inventory_assets a ON a.asset_id = s.asset_id "
        "JOIN inventory_sources src ON src.source_id = a.source_id "
        f"WHERE a.is_active = TRUE AND s.is_active = TRUE AND src.is_active = TRUE "
        f"AND LOWER(a.extension) IN ({exts}) {clause}",
        args,
    ).fetchall()

    per_well: dict[str, dict[str, Any]] = {}
    for row in rows:
        (rel_path, ext, probe_status, probe_json, source_name, measurement_code,
         pwls_name, canonical_unit, depth_from, depth_to, depth_unit,
         mapping_status, evidence_json) = row
        try:
            probe = json.loads(probe_json) if probe_json else {}
        except (TypeError, ValueError):
            probe = {}
        well = resolve_well(probe.get("well"), rel_path)
        evidence = {}
        try:
            evidence = json.loads(evidence_json) if evidence_json else {}
        except (TypeError, ValueError):
            evidence = {}
        record = {
            "well": well, "path": rel_path, "ext": (ext or "").lower(), "probe_status": probe_status,
            "source_name": source_name, "measurement_code": measurement_code,
            "pwls_name": pwls_name, "canonical_unit": canonical_unit,
            "depth_from": depth_from, "depth_to": depth_to, "depth_unit": depth_unit,
            "mapping_status": mapping_status,
            "unit": evidence.get("unit"), "frame": evidence.get("frame"),
            "tool": evidence.get("acquired_tool") or (evidence.get("pwls_tool") or {}).get("tool_name"),
            "tool_code": (evidence.get("pwls_tool") or {}).get("tool_code"),
            "logging_method": (evidence.get("pwls_tool") or {}).get("logging_method"),
        }
        slot = per_well.setdefault(well, {
            "resolved": defaultdict(list), "unmapped": defaultdict(list), "files": set(),
            "file_exts": set(),
        })
        slot["files"].add(rel_path)
        slot["file_exts"].add(((ext or "").lower(), rel_path))
        if measurement_code:
            slot["resolved"][measurement_code].append(record)
        else:
            slot["unmapped"][source_name].append(record)

    wells: list[dict[str, Any]] = []
    totals = Counter()
    for well in sorted(per_well):
        slot = per_well[well]
        measurements = []
        for measurement_code, group in slot["resolved"].items():
            rows_for = group
            files = {row["path"] for row in rows_for}
            formats = sorted({row["ext"] for row in rows_for if row["ext"] in DIGITAL_LOG_EXTS})
            units = sorted({row["unit"] for row in rows_for if row["unit"]})
            pwls = next((row["pwls_name"] for row in rows_for if row["pwls_name"]), None)
            canonical = next((row["canonical_unit"] for row in rows_for if row["canonical_unit"]), None)
            measurements.append({
                "measurement_code": measurement_code,
                "pwls_name": pwls,
                "canonical_unit": canonical,
                "mnemonics": sorted({row["source_name"] for row in rows_for}),
                "units_observed": units,
                "files": len(files),
                "formats": formats,
                "curves": len(rows_for),
                "depth": _spans(rows_for),
                "mapping_status": sorted({row["mapping_status"] for row in rows_for if row["mapping_status"]}),
                "pwls_tools": sorted({row["tool"] for row in rows_for if row["tool"]}),
                "load_candidate": True,
            })
        measurements.sort(key=lambda item: item["measurement_code"])
        unmapped = []
        for source_name, group in slot["unmapped"].items():
            files = {row["path"] for row in group}
            unmapped.append({
                "mnemonic": source_name,
                "files": len(files),
                "formats": sorted({row["ext"] for row in group if row["ext"] in DIGITAL_LOG_EXTS}),
                "curves": len(group),
                "depth": _spans(group),
            })
        unmapped.sort(key=lambda item: item["mnemonic"])
        format_files = Counter(ext for ext, _path in slot["file_exts"] if ext)
        wells.append({
            "well": well,
            "measurement_count": len(measurements),
            "measurements": measurements,
            "unmapped_mnemonic_count": len(unmapped),
            "unmapped_mnemonics": unmapped,
            "contributing_files": len(slot["files"]),
            "source_formats": dict(sorted(format_files.items())),
            "pwls_tools": sorted({
                row["tool"] for group in slot["resolved"].values() for row in group if row["tool"]
            }),
            "curve_rows": sum(len(group) for group in slot["resolved"].values())
                         + sum(len(group) for group in slot["unmapped"].values()),
        })
        totals["wells"] += 1
        totals["measurements"] += len(measurements)
        totals["unmapped_mnemonics"] += len(unmapped)
    return {
        "status": "complete",
        "source_id": source_id,
        "well_count": len(wells),
        "totals": dict(totals),
        "wells": wells,
    }
