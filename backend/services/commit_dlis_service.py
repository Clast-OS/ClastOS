"""DLIS commit service — writes one parsed DLIS frame to the database."""
import uuid
from typing import Any

from loaders.dlis_parser import parse_dlis_file
from services.curve_family import resolve_family, valid_count
from services.commit_helpers import (
    bulk_insert_curve_data,
    create_well,
    find_existing_well,
    log_dlis_load,
)
from services.dataset_naming import get_unique_dataset_name
from services.measurement_resolver import resolve_column
from vault.vault import get_file_path
from database.project_service import cleanup_empty_curves


def commit_dlis(
    conn,
    project_path: str,
    vault_file_path: str,
    filename: str,
    user_id: str,
    project_id: str,
    logical_file_index: int = 0,
    frame_name: str | None = None,
) -> dict[str, Any]:
    """Parse one DLIS frame and write its channels as curves."""
    full_path = get_file_path(project_path, vault_file_path)
    result = parse_dlis_file(
        full_path,
        logical_file_index=logical_file_index,
        frame_name=frame_name,
    )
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

    base_name = get_unique_dataset_name(conn, well_id, "Raw DLIS")
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type,"
        " source_file_id, date_loaded, loaded_by, depth_type)"
        " VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, 'MD')",
        (dataset_id, well_id, base_name, "DLIS", file_id, user_id),
    )

    primary_depths = result["primary_depths"]
    curves_written = 0
    total_rows = 0

    conn.execute("BEGIN TRANSACTION")
    try:
        for curve in result["curves"]:
            total_rows += _insert_curve(conn, curve, well_id, dataset_id, well_meta, user_id, primary_depths)
            curves_written += 1
        conn.execute("UPDATE vault_files SET well_id = ? WHERE file_path = ?", (well_id, vault_file_path))
        conn.execute("COMMIT")
    except Exception as e:
        conn.execute("ROLLBACK")
        raise e

    log_dlis_load(conn, user_id, well_id, well_name, filename)
    cleanup_empty_curves(conn)

    from services.coverage_backfill import backfill_in_background
    backfill_in_background()

    return {
        "status": "complete", "well_id": well_id,
        "stats": {"wells_created": wells_created, "datasets_created": 1,
                  "curves_written": curves_written, "rows_written": total_rows},
    }


def _insert_curve(conn, curve: dict, well_id: str, dataset_id: str,
                  well_meta: dict, user_id: str, depths) -> int:
    """Insert a single DLIS channel and its data. Returns rows written."""
    import numpy as np

    mnemonic = curve["mnemonic_standard"] or curve["mnemonic_original"]
    values = np.asarray(curve["data"]["values"], dtype=float)
    flags = np.asarray(curve["data"]["quality_flags"], dtype=np.int32)
    unit = curve["unit_original"]
    point_count = len(values)
    curve_id = str(uuid.uuid4())

    resolved = resolve_column(conn, mnemonic, dataset_type="dlis")
    auto_measurement = resolved["measurement"] if resolved.get("confidence", 0) >= 0.5 else None
    auto_source = "auto" if auto_measurement else None

    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name,"
        " curve_name_original, curve_type, unit_original, unit, depth_from,"
        " depth_to, point_count, date_loaded, loaded_by, measurement, measurement_source,"
        " family, valid_count, total_count)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?)",
        (curve_id, dataset_id, well_id, mnemonic, curve["mnemonic_original"], mnemonic,
         unit, unit, well_meta.get("STRT", 0), well_meta.get("STOP", 0),
         point_count, user_id, auto_measurement, auto_source,
         resolve_family(conn, mnemonic), valid_count(flags), point_count),
    )
    bulk_insert_curve_data(conn, curve_id, depths, values, flags, unit)
    return point_count
