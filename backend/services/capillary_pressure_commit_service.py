"""Commit parsed capillary pressure data to DuckDB."""
from __future__ import annotations

import json
import os
import uuid
from typing import Any, Dict, Optional

import duckdb

from loaders.capillary_pressure_parser import parse_capillary_file
from services.loading_service import resolve_project
from vault.vault import get_file_path

_WELL_NAME_KEYS = ("well", "well name", "well_name", "wellname", "well id", "well_id", "wellbore", "well bore")
_PLACEHOLDER_NAMES = {"", "none", "n/a", "na", "-", "unknown", "null"}


def _well_name_from_metadata(parsed: Dict[str, Any]) -> Optional[str]:
    """Return a well name embedded in the file metadata, if any."""
    for s in parsed.get("samples", []):
        meta = s.get("metadata") or {}
        for k, v in meta.items():
            kl = str(k).strip().lower()
            if kl in _WELL_NAME_KEYS:
                val = str(v).strip()
                if val.lower() not in _PLACEHOLDER_NAMES:
                    return val
    return None


def delete_capillary_dataset(conn: duckdb.DuckDBPyConnection, dataset_id: str) -> Dict[str, Any]:
    """Remove a committed capillary pressure dataset and its derived well curves."""
    row = conn.execute(
        "SELECT derived_dataset_id FROM cp_datasets WHERE dataset_id = ?", [dataset_id]
    ).fetchone()
    if row is None:
        raise FileNotFoundError("capillary dataset not found")
    derived_id = row[0]
    sample_ids = [
        r[0] for r in conn.execute(
            "SELECT sample_id FROM cp_samples WHERE dataset_id = ?", [dataset_id]
        ).fetchall()
    ]
    for sid in sample_ids:
        conn.execute("DELETE FROM cp_points WHERE sample_id = ?", [sid])
    conn.execute("DELETE FROM cp_samples WHERE dataset_id = ?", [dataset_id])
    conn.execute("DELETE FROM cp_datasets WHERE dataset_id = ?", [dataset_id])
    if derived_id:
        curve_ids = [
            r[0] for r in conn.execute(
                "SELECT curve_id FROM curves WHERE dataset_id = ?", [derived_id]
            ).fetchall()
        ]
        for cid in curve_ids:
            conn.execute("DELETE FROM curve_data WHERE curve_id = ?", [cid])
        conn.execute("DELETE FROM curves WHERE dataset_id = ?", [derived_id])
        conn.execute("DELETE FROM datasets WHERE dataset_id = ?", [derived_id])
    return {"deleted": True, "dataset_id": dataset_id, "derived_dataset_id": derived_id}


def commit_capillary_file(
    conn: duckdb.DuckDBPyConnection,
    vault_file_path: str,
    project_path: Optional[str] = None,
    well_id: Optional[str] = None,
    name_override: Optional[str] = None,
    project_id: Optional[str] = None,
) -> Dict[str, Any]:
    if project_path:
        project_path = resolve_project(project_path)
        from vault.vault import get_file_path
        full_path = get_file_path(project_path, vault_file_path)
        parsed = parse_capillary_file(full_path, preview_only=False)
    else:
        parsed = parse_capillary_file(vault_file_path, preview_only=False)

    # resolve project_id
    if project_id is None and well_id:
        row = conn.execute("SELECT project_id FROM wells WHERE well_id = ?", [well_id]).fetchone()
        if row:
            project_id = row[0]
    if project_id is None:
        r = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()
        project_id = r[0] if r else None

    # create (or reuse) a well if none provided
    well_created = False
    if well_id is None and project_id is not None:
        fallback_name = (
            name_override
            or (parsed.get("samples") or [{}])[0].get("sample_name")
            or os.path.splitext(os.path.basename(vault_file_path))[0]
        )
        resolved_name = _well_name_from_metadata(parsed) or fallback_name
        existing = conn.execute(
            "SELECT well_id FROM wells WHERE project_id = ? AND lower(well_name) = lower(?) AND is_active = TRUE",
            [project_id, resolved_name],
        ).fetchone()
        if existing:
            well_id = existing[0]
        else:
            well_id = str(uuid.uuid4())
            conn.execute(
                "INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, ?, 'SYSTEM')",
                [well_id, project_id, resolved_name],
            )
            well_created = True

    well_name = None
    if well_id:
        row = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
        well_name = row[0] if row else None

    dataset_id = str(uuid.uuid4())
    mtype = parsed.get("measurement_type") or "MICP"
    name = name_override or (vault_file_path.split("/")[-1] if vault_file_path else "capillary")
    conn.execute(
        "INSERT INTO cp_datasets (dataset_id, project_id, well_id, name, measurement_type, source_file, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [dataset_id, project_id, well_id, name, mtype, vault_file_path, json.dumps({"confidence": parsed.get("confidence")})],
    )

    sample_count = 0
    point_count = 0
    for s in parsed.get("samples", []):
        sample_id = str(uuid.uuid4())
        porosity = None
        perm = None
        pv = None
        bv = None
        meta = s.get("metadata") or {}
        # best-effort porosity/permeability from metadata
        for k, v in meta.items():
            kl = k.lower()
            if porosity is None and "porosity" in kl:
                try:
                    porosity = float(str(v).replace("%", ""))
                    if porosity > 1:
                        porosity = porosity / 100.0
                except (ValueError, TypeError):
                    pass
            if perm is None and "permeab" in kl:
                try:
                    perm = float(str(v))
                except (ValueError, TypeError):
                    pass
            if pv is None and "pore volume" in kl:
                try:
                    pv = float(str(v))
                except (ValueError, TypeError):
                    pass
            if bv is None and "bulk volume" in kl:
                try:
                    bv = float(str(v))
                except (ValueError, TypeError):
                    pass
        depth = s.get("depth_m")
        meta_out = dict(meta)
        if s.get("raw_columns"):
            meta_out["_raw_columns"] = s.get("raw_columns")
        conn.execute(
            "INSERT INTO cp_samples (sample_id, dataset_id, sample_name, depth_m, porosity, permeability_md, pore_volume_cm3, bulk_volume_cm3, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [sample_id, dataset_id, s.get("sample_name", "sample"), depth, porosity, perm, pv, bv, json.dumps(meta_out, default=str)],
        )
        sample_count += 1
        for i, row in enumerate(s.get("raw_rows", [])):
            point_id = str(uuid.uuid4())
            pc = None
            sw = None
            # try extract pc/sw from curve_points if aligned; else from row
            if i < len(s.get("curve_points", [])):
                cp = s["curve_points"][i]
                pc = cp.get("pc_psia") or cp.get("pc")
                sw = cp.get("sw_frac") or cp.get("sw")
            raw_json = json.dumps(row)
            conn.execute(
                "INSERT INTO cp_points (point_id, sample_id, point_index, pc_psia, sw_frac, raw_json) VALUES (?, ?, ?, ?, ?, ?)",
                [point_id, sample_id, i, pc, sw, raw_json],
            )
            point_count += 1

    # Derived 1D curves for well canvas (porosity, permeability) only when the
    # file actually carries porosity/permeability values for depth-located samples.
    # (Previously a depth-only file still produced empty PORO_CP/PERM_CP curves.)
    derived_dataset_id = None
    poro_curve_id = None
    perm_curve_id = None
    if well_id:
        cur = conn.execute(
            "SELECT sample_name, depth_m, porosity, permeability_md FROM cp_samples WHERE dataset_id = ?",
            [dataset_id],
        ).fetchall()
        poro_rows = [r for r in cur if r[1] is not None and r[2] is not None]
        perm_rows = [r for r in cur if r[1] is not None and r[3] is not None]
        if poro_rows or perm_rows:
            depth_rows = [r for r in cur if r[1] is not None]
            depths = [r[1] for r in depth_rows]
            derived_dataset_id = str(uuid.uuid4())
            name_ds = f"{name} (derived)"
            conn.execute(
                "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, depth_from, depth_to, date_loaded, loaded_by, is_active) VALUES (?, ?, ?, 'capillary_derived', 'MD', ?, ?, CURRENT_TIMESTAMP, 'SYSTEM', TRUE)",
                [derived_dataset_id, well_id, name_ds, min(depths), max(depths)],
            )
            if poro_rows:
                poro_curve_id = str(uuid.uuid4())
                poro_depths = [r[1] for r in poro_rows]
                conn.execute(
                    "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by, is_active) VALUES (?, ?, ?, 'PORO_CP', 'float', 'v/v', ?, ?, ?, CURRENT_TIMESTAMP, 'SYSTEM', TRUE)",
                    [poro_curve_id, derived_dataset_id, well_id, min(poro_depths), max(poro_depths), len(poro_rows)],
                )
                for _name, depth, poro, _perm in poro_rows:
                    conn.execute(
                        "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'v/v', 0)",
                        [poro_curve_id, depth, depth, poro, poro],
                    )
            if perm_rows:
                perm_curve_id = str(uuid.uuid4())
                perm_depths = [r[1] for r in perm_rows]
                conn.execute(
                    "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by, is_active) VALUES (?, ?, ?, 'PERM_CP', 'float', 'mD', ?, ?, ?, CURRENT_TIMESTAMP, 'SYSTEM', TRUE)",
                    [perm_curve_id, derived_dataset_id, well_id, min(perm_depths), max(perm_depths), len(perm_rows)],
                )
                for _name, depth, _poro, perm in perm_rows:
                    conn.execute(
                        "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'mD', 0)",
                        [perm_curve_id, depth, depth, perm, perm],
                    )
            # link back to cp_datasets
            conn.execute(
                "UPDATE cp_datasets SET derived_dataset_id = ?, porosity_curve_id = ?, permeability_curve_id = ? WHERE dataset_id = ?",
                [derived_dataset_id, poro_curve_id, perm_curve_id, dataset_id],
            )

    return {
        "dataset_id": dataset_id,
        "measurement_type": mtype,
        "sample_count": sample_count,
        "point_count": point_count,
        "well_id": well_id,
        "well_name": well_name,
        "well_created": well_created,
        "derived_dataset_id": derived_dataset_id,
        "porosity_curve_id": poro_curve_id,
        "permeability_curve_id": perm_curve_id,
    }