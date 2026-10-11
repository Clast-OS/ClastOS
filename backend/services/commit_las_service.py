"""LAS commit service — writes parsed LAS data to database."""
import uuid
from typing import Dict, Any
import numpy as np
from services.las_parser_service import parse_las_file
from services.curve_family import resolve_family, valid_count
from services.dataset_import_service import get_unique_dataset_name
from services.commit_helpers import bulk_insert_curve_data, log_las_load, create_well, find_existing_well
from services.depth_units import convert_depths, file_depth_unit_las, project_unit_system
from services.measurement_resolver import resolve_column
from vault.vault import get_file_path
from database.project_service import cleanup_empty_curves


def _convert_well_depths(
    conn, project_id: str, full_path: str, result: Dict[str, Any], well_meta: Dict[str, Any],
) -> tuple:
    """Project-unit depths plus untouched originals; originals stay in depth_original."""
    project_unit = project_unit_system(conn, project_id)
    file_unit = file_depth_unit_las(full_path, result, well_meta)
    raw = np.asarray(result["primary_depths"], dtype=float)
    depths, factor = convert_depths(raw, file_unit, project_unit)
    meta = dict(well_meta)
    if factor is not None and factor != 1.0:
        meta["STRT"] = float(well_meta.get("STRT", 0) or 0) * factor
        meta["STOP"] = float(well_meta.get("STOP", 0) or 0) * factor
    info = {
        "depth_unit_original": file_unit or None,
        "depth_unit_project": project_unit,
        "depth_conversion_applied": factor is not None and factor != 1.0,
    }
    return depths, raw, meta, info


def commit_las(
    conn, project_path: str, vault_file_path: str, filename: str,
    user_id: str, project_id: str,
) -> Dict[str, Any]:
    """Parse LAS file and write all curves to database."""
    full_path = get_file_path(project_path, vault_file_path)
    result = parse_las_file(full_path)
    well_meta = result["well_metadata"]
    well_name = well_meta.get("WELL", "Unknown")

    well_id = find_existing_well(conn, well_name, project_id)
    wells_created = 0
    if not well_id:
        well_id = create_well(conn, well_meta, project_id, user_id)
        wells_created = 1

    dataset_id = str(uuid.uuid4())
    file_rec = conn.execute(
        "SELECT file_id FROM vault_files WHERE file_path = ?", [vault_file_path]
    ).fetchone()
    file_id = file_rec[0] if file_rec else None

    base_name = get_unique_dataset_name(conn, well_id, "Raw LAS")
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, source_file_id, date_loaded, loaded_by, depth_type) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, 'MD')",
        (dataset_id, well_id, base_name, "LAS", file_id, user_id),
    )

    primary_depths, original_depths, well_meta, depth_info = _convert_well_depths(
        conn, project_id, full_path, result, well_meta)
    curves_written = 0
    total_rows = 0

    conn.execute("BEGIN TRANSACTION")
    try:
        for curve in result["curves"]:
            _insert_curve(conn, curve, well_id, dataset_id, well_meta, user_id, primary_depths, original_depths)
            curves_written += 1
            total_rows += curve["data"]["values"].shape[0] if hasattr(curve["data"]["values"], "shape") else len(curve["data"]["values"])
        conn.execute("UPDATE vault_files SET well_id = ? WHERE file_path = ?", (well_id, vault_file_path))
        conn.execute("COMMIT")
    except Exception as e:
        conn.execute("ROLLBACK")
        raise e

    # Same-dataset duplicates only (e.g. a file carrying one mnemonic twice):
    # cross-dataset same-name curves are legitimate versions and stay active
    # for the ambiguity UX. Scoped to the just-written dataset.
    from services.curve_dedupe import dedupe_duplicate_curves
    dedupe_duplicate_curves(conn, well_id, dataset_id=dataset_id, actor_user_id=user_id)

    log_las_load(conn, user_id, well_id, well_name, filename)
    cleanup_empty_curves(conn)

    from services.coverage_backfill import backfill_in_background
    backfill_in_background()

    return {
        "status": "complete", "well_id": well_id,
        "stats": {"wells_created": wells_created, "datasets_created": 1,
                  "curves_written": curves_written, "rows_written": total_rows,
                  **depth_info},
    }


def _insert_curve(conn, curve: dict, well_id: str, dataset_id: str,
                  well_meta: dict, user_id: str, depths, depths_original=None) -> None:
    """Insert a single curve and its data."""
    mnemonic = curve["mnemonic_standard"] or curve["mnemonic_original"]
    values = curve["data"]["values"]
    flags = curve["data"]["quality_flags"]
    unit = curve["unit_original"]
    point_count = len(values)
    curve_id = str(uuid.uuid4())

    resolved = resolve_column(conn, mnemonic, dataset_type="las")
    auto_measurement = resolved["measurement"] if resolved.get("confidence", 0) >= 0.5 else None
    auto_source = "auto" if auto_measurement else None

    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, date_loaded, loaded_by, measurement, measurement_source, family, valid_count, total_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?)",
        (curve_id, dataset_id, well_id, mnemonic, curve["mnemonic_original"], mnemonic, unit, unit, well_meta.get("STRT", 0), well_meta.get("STOP", 0), point_count, user_id, auto_measurement, auto_source, resolve_family(conn, mnemonic), valid_count(flags), point_count),
    )
    bulk_insert_curve_data(conn, curve_id, depths, values, flags, unit, depths_original)
