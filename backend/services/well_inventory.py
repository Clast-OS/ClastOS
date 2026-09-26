"""Comprehensive per-well archive inventory.

Consolidates, for every well the catalog knows, one informative record:
identity, the data categories present (mudlog, LWD, wireline, core, image,
tops, reports, ...), curve/tool coverage with special-log detection, core and
tops availability, document/table evidence, and data-quality gaps.

Everything is derived from the persisted catalog (assets, semantics, documents,
tables) plus the archive's own directory taxonomy and channel/description
signals. No LLM, no guessing from a prompt: each fact is traceable to a file or
a resolved measurement.
"""
from __future__ import annotations

import json
import re
from collections import Counter, defaultdict
from typing import Any

from services.digital_log_inventory import canonical_well_name, resolve_well

# --- archive data-category taxonomy (derived from the top-level directory) ---
CATEGORY_BY_TOPLEVEL = {
    "mud_log": "mudlog", "mudlog": "mudlog",
    "lwd_ewl": "logs", "lwd": "logs",
    "pressure": "pressure",
    "composite": "composite",
    "petrophysical_interpretation": "interpretation",
    "lfp": "logs",
    "image": "image",
    "vsp_velocity": "velocity_seismic",
    "core": "core",
    "production_logs": "production",
    "integrity_logs": "integrity",
    "biostrat": "biostrat",
    "geochem": "geochem",
    "div_reports": "reports",
}

# --- special-log detection: evidence = (label, required measurement substrings) ---
# A special log is reported only when the well actually carries the channels it
# is defined by, so it never appears speculatively.
SPECIAL_LOG_SIGNATURES = [
    ("image_log", ("azimuthal_", "image_", "_image", "gamma_image", "acoustic_image")),
    ("dipole_shear", ("acoustic_slowness", "shear_slowness", "sonic_dts", "phase_shift_resistivity")),
    ("spectral_gamma_neutron", ("spectral_", "elemental", "gamma_ray_density", "calcium", "silicon", "iron", "sulfur")),
    ("nuclear", ("neutron_porosity", "gamma_ray", "photoelectric_factor", "natural_gamma")),
    ("electromagnetic_resistivity", ("resistivity_deep", "resistivity_medium", "resistivity_shallow", "array_conductivity", "attenuation_resistivity", "phase_shift_resistivity")),
    ("acoustic_sonic", ("sonic_dt", "acoustic_slowness", "acoustic_velocity", "acoustic_travel_time")),
    ("pressure", ("pressure", "annulus_pressure")),
    ("temperature", ("temperature", "annulus_temperature")),
    ("permeability", ("permeability",)),
    ("mdt_mwd", ("mdt", "mwd", "bit_", "mud_", "weight_on_bit", "hook_load", "penetration_rate", "rotational_speed", "torque", "equivalent_circulating_density")),
    ("production_log", ("gas_oil_ratio", "gor", "total_gas", "methane", "oil_", "water_")),
]

# --- asset-kind friendly labels ---
KIND_LABELS = {
    "digital_log": "Digital logs (LAS/DLIS/LIS)",
    "document": "Documents (PDF/DOCX/TXT)",
    "tabular": "Tabular data (CSV/XLSX/ASC)",
    "image": "Images (TIF/PNG/JPG)",
    "seismic": "Seismic (SEG/PDS)",
    "geometry": "Geometry (CGM)",
    "archive": "Archives (ZIP/TAR)",
    "unknown": "Other",
}


def _flag(description: str) -> bool:
    return "flag" in description.lower()


def _special_logs(measurements: set[str], log_tools: set[str]) -> list[str]:
    found = []
    for label, sigs in SPECIAL_LOG_SIGNATURES:
        if any(any(sig in m for m in measurements) for sig in sigs):
            found.append(label)
        elif any(any(sig in t.lower() for t in log_tools) for sig in sigs):
            found.append(label)
    return sorted(set(found))


def _toplevel_category(relative_path: str) -> str | None:
    parts = str(relative_path or "").replace("\\", "/").split("/")
    if len(parts) < 2:
        return "root"  # file sits at the archive root; not a category
    top = parts[0]
    key = re.sub(r"^\d+[._-]*", "", top).strip().lower().replace(" ", "_")
    return CATEGORY_BY_TOPLEVEL.get(key, key or None)


def build_well_inventory(conn, *, source_id: str | None = None,
                        facies: dict[str, dict[str, Any]] | None = None) -> dict[str, Any]:
    """Build the comprehensive per-well inventory from the persisted catalog."""
    # Facies workbooks key wells by raw "Common Well Name" (e.g. "15/9-19 BT2",
    # "NO_15/9-F-1_C"); normalize through the same canonicalizer as the log
    # grouping so interpretation intervals attach to their wells.
    if facies:
        facies = {canonical_well_name(name): val for name, val in facies.items()}
    clause = "AND a.source_id = ?" if source_id else ""
    args = [source_id] if source_id else []
    rows = conn.execute(
        "SELECT a.asset_id, a.relative_path, a.extension, a.asset_kind, "
        "       a.domain_tags_json, a.probe_status, a.probe_json, s.root_path "
        "FROM inventory_assets a JOIN inventory_sources s ON s.source_id = a.source_id "
        f"WHERE a.is_active = TRUE AND s.is_active = TRUE {clause}",
        args,
    ).fetchall()

    # per-asset semantics
    sem_by_asset: dict[str, list[tuple]] = defaultdict(list)
    for row in conn.execute(
        "SELECT asset_id, source_name, measurement_code, pwls_name, evidence_json "
        "FROM inventory_semantics WHERE is_active = TRUE"
    ).fetchall():
        sem_by_asset[row[0]].append(row)

    doc_by_asset: dict[str, list[tuple]] = defaultdict(list)
    for row in conn.execute(
        "SELECT asset_id, well_name, document_kind, evidence_status, staging_status "
        "FROM inventory_documents WHERE is_active = TRUE"
    ).fetchall():
        doc_by_asset[row[0]].append(row)

    table_by_asset: dict[str, list[tuple]] = defaultdict(list)
    for row in conn.execute(
        "SELECT asset_id, table_name, classification, row_estimate "
        "FROM inventory_tables WHERE is_active = TRUE"
    ).fetchall():
        table_by_asset[row[0]].append(row)

    wells: dict[str, dict[str, Any]] = {}
    for asset_id, rel_path, ext, kind, tags_json, probe_status, probe_json, _root in rows:
        try:
            probe = json.loads(probe_json) if probe_json else {}
        except (TypeError, ValueError):
            probe = {}
        well = resolve_well(probe.get("well"), rel_path)
        category = _toplevel_category(rel_path)
        kind = kind or "unknown"
        ext = (ext or "").lower()
        try:
            tags = json.loads(tags_json) if tags_json else []
        except (TypeError, ValueError):
            tags = []

        slot = wells.setdefault(well, {
            "measurements": set(), "unmapped": set(), "tools": set(), "log_tools": set(),
            "categories": Counter(), "file_kinds": Counter(), "exts": Counter(),
            "errors": 0, "duplicates": 0, "probed": 0,
            "docs": [], "tables": [], "core_files": [], "tops_present": False,
            "depths": [], "flag_channels": set(), "domain_tags": set(),
        })

        slot["categories"][category or "other"] += 1
        slot["file_kinds"][kind] += 1
        if ext:
            slot["exts"][ext] += 1
        for tag in tags:
            slot["domain_tags"].add(tag)
        if probe.get("error"):
            slot["errors"] += 1
        if probe_status == "probed":
            slot["probed"] += 1

        for _sid, source_name, measurement_code, _pwls, evidence_json in sem_by_asset.get(asset_id, []):
            if measurement_code:
                slot["measurements"].add(measurement_code)
            else:
                slot["unmapped"].add(source_name)
            try:
                ev = json.loads(evidence_json) if evidence_json else {}
            except (TypeError, ValueError):
                ev = {}
            tool = ev.get("acquired_tool") or (ev.get("pwls_tool") or {}).get("tool_name")
            if tool and measurement_code:
                slot["tools"].add(tool)
                if kind == "digital_log":
                    slot["log_tools"].add(tool)
            if _flag(str(ev.get("description") or "")) or "flag" in (source_name or "").lower():
                slot["flag_channels"].add(source_name)

        for _did, d_well, d_kind, d_ev, d_stage in doc_by_asset.get(asset_id, []):
            slot["docs"].append({"well": d_well, "kind": d_kind, "evidence": d_ev, "staging": d_stage})
            if d_kind == "formation_top" or "formation_tops" in slot["domain_tags"]:
                slot["tops_present"] = True
        for _tid, table_name, classification, _est in table_by_asset.get(asset_id, []):
            slot["tables"].append({"name": table_name, "classification": classification})
            if classification == "formation_top" or "formation_tops" in slot["domain_tags"]:
                slot["tops_present"] = True
        if category == "core" or "core" in slot["domain_tags"]:
            slot["core_files"].append(rel_path)

        # depth coverage from probes
        start, stop = probe.get("start"), probe.get("stop")
        if isinstance(start, (int, float)) and isinstance(stop, (int, float)):
            slot["depths"].append((start, stop, probe.get("unit")))

    out: list[dict[str, Any]] = []
    totals = Counter()
    for well in sorted(wells):
        s = wells[well]
        # Depth envelopes are grouped by axis unit: files in one well mix
        # meters, feet, seconds (time-indexed pressure runs) and 0.1-in DLIS
        # indices, which must never be min/maxed together.
        by_unit: dict[str, list[tuple]] = defaultdict(list)
        for start, stop, unit in s["depths"]:
            by_unit[str(unit or "unknown").strip().lower()].append((start, stop))
        envelopes = [
            {"unit": unit,
             "from": min(v[0] for v in vals),
             "to": max(v[1] for v in vals),
             "files": len(vals)}
            for unit, vals in sorted(by_unit.items())
        ]
        primary = max(envelopes, key=lambda e: e["files"]) if envelopes else None
        depth_from = primary["from"] if primary else None
        depth_to = primary["to"] if primary else None
        depth_unit = primary["unit"] if primary and primary["unit"] != "unknown" else None
        has_core = bool(s["core_files"])
        has_tops = bool(s["tops_present"])
        has_logs = s["file_kinds"].get("digital_log", 0) > 0
        fac = (facies or {}).get(well)
        if fac:
            has_tops = True
            totals["with_facies_tops"] += 1
        data_categories = dict(sorted(s["categories"].items()))
        # Distinguish a real data-bearing well from a stray document/folder group
        # that merely contains a well-like token in its name.
        if has_logs:
            group_kind = "well_with_logs"
        elif has_core or has_tops:
            group_kind = "well_interpretation_data"
        else:
            group_kind = "document_or_folder_group"
        record = {
            "well": well,
            "group_kind": group_kind,
            "has_digital_logs": has_logs,
            "has_core": has_core,
            "has_tops": has_tops,
            "data_categories": data_categories,
            "file_kinds": {KIND_LABELS.get(k, k): n for k, n in sorted(s["file_kinds"].items())},
            "file_count": sum(s["file_kinds"].values()),
            "digital_log_files": s["file_kinds"].get("digital_log", 0),
            "document_files": s["file_kinds"].get("document", 0),
            "depth": {"from": depth_from, "to": depth_to, "unit": depth_unit,
                        "by_unit": envelopes, "mixed_units": len(envelopes) > 1},
            "measurements": {
                "count": len(s["measurements"]),
                "list": sorted(s["measurements"]),
                "unmapped_mnemonics": len(s["unmapped"]),
            },
            "tools": sorted(s["tools"]),
            "log_tools": sorted(s["log_tools"]),
            "special_logs": _special_logs(s["measurements"], s["log_tools"]),
            "core_files": len(s["core_files"]),
            "documents": len(s["docs"]),
            "tables": len(s["tables"]),
            "quality": {
                "probe_errors": s["errors"],
                "unmapped_mnemonics": len(s["unmapped"]),
            },
        }
        if fac:
            record["facies_tops"] = {
                "kind": "facies_intervals_not_formation_tops",
                "top_count": fac["top_count"],
                "intervals": fac["intervals"],
                "depth_from": fac["depth_from"],
                "depth_to": fac["depth_to"],
                "facies_classes": fac["facies_classes"],
                "available": True,
                "loaded": False,
            }
        out.append(record)
        totals["wells"] += 1
        totals[group_kind] += 1
        totals["with_logs"] += has_logs
        totals["with_core"] += has_core
        totals["with_tops"] += has_tops

    # Presentation: real data wells first; interpretation/document material is
    # grouped and flagged as available for optional PDF analysis, never mixed in
    # as if it were a loadable well. UNATTRIBUTED is not a well: its files are
    # surfaced separately as needs-attribution so they are never silently
    # counted as a data-bearing well nor silently dropped.
    unattributed = [r for r in out if r["well"] == "UNATTRIBUTED"]
    data_wells = [r for r in out
                  if r["group_kind"] in ("well_with_logs", "well_interpretation_data")
                  and r["well"] != "UNATTRIBUTED"]
    data_wells.sort(key=lambda r: (-r["measurements"]["count"], r["well"]))
    interp_groups: dict[str, list[str]] = defaultdict(list)
    for r in out:
        if r["group_kind"] == "document_or_folder_group":
            cats = [c for c in r["data_categories"] if c not in ("root",)]
            label = cats[0] if cats else "other"
            interp_groups[label].append(r["well"])
    analysis_queue = [
        {
            "category": cat,
            "group_count": len(names),
            "example_groups": sorted(names)[:8],
            "note": "Interpretation/document material. Not loaded. Available for "
                    "optional PDF analysis and typed-record import on request.",
        }
        for cat, names in sorted(interp_groups.items(), key=lambda kv: -len(kv[1]))
    ]
    totals["unattributed_files"] = sum(r["file_count"] for r in unattributed)
    return {
        "status": "complete",
        "source_id": source_id,
        "well_count": len(data_wells),
        "totals": dict(totals),
        "wells": data_wells,
        "analysis_queue": analysis_queue,
        "analysis_queue_groups": sum(len(v) for v in interp_groups.values()),
        "unattributed": [
            {"file_count": r["file_count"], "file_kinds": r["file_kinds"],
             "data_categories": r["data_categories"],
             "measurements": r["measurements"]["count"]}
            for r in unattributed
        ],
    }
