"""LAS commit service — writes parsed LAS data to database."""
from __future__ import annotations

import uuid
from typing import Dict, Any

from services.las_parser_service import parse_las_file
from services.dataset_import_service import get_unique_dataset_name
from services.commit_helpers import bulk_insert_curve_data, log_las_load, create_well, find_existing_well
from services.measurement_resolver import resolve_column
from vault.vault import get_file_path
from database.project_service import cleanup_empty_curves

from .insert_curve import insert_curve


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

    primary_depths = result["primary_depths"]
    curves_written = 0
    total_rows = 0

    conn.execute("BEGIN TRANSACTION")
    try:
        for curve in result["curves"]:
            insert_curve(conn, curve, well_id, dataset_id, well_meta, user_id, primary_depths)
            curves_written += 1
            total_rows += curve["data"]["values"].shape[0] if hasattr(curve["data"]["values"], "shape") else len(curve["data"]["values"])
        conn.execute("UPDATE vault_files SET well_id = ? WHERE file_path = ?", (well_id, vault_file_path))
        conn.execute("COMMIT")
    except Exception as e:
        conn.execute("ROLLBACK")
        raise e

    log_las_load(conn, user_id, well_id, well_name, filename)
    cleanup_empty_curves(conn)

    return {
        "status": "complete", "well_id": well_id,
        "stats": {"wells_created": wells_created, "datasets_created": 1,
                  "curves_written": curves_written, "rows_written": total_rows},
    }
