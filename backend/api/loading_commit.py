"""Loading pipeline - Commit route for LAS and CSV files."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from pathlib import Path
import uuid
import numpy as np
from typing import Optional

from services.las_parser_service import parse_las_file, detect_file_type
from services.dataset_import_service import import_formation_tops_csv, get_unique_dataset_name
from database.connection import get_db, get_active_project
from vault.vault import get_file_path
from database.project_service import cleanup_empty_curves

router = APIRouter(tags=["loading"])


class CommitRequest(BaseModel):
    project_path: Optional[str] = None
    vault_file_path: str
    filename: str
    formation_column: Optional[str] = None
    depth_column: Optional[str] = None
    well_id: Optional[str] = None
    data_start_row: int = 2
    depth_unit: str = "m"
    project_unit: str = "m"


def _resolve_project(request_path: Optional[str]) -> str:
    """Resolve project path and ensure DB connection."""
    project_path = request_path
    if not project_path:
        active = get_active_project()
        project_path = active.get("project_path") if active else None

    if not project_path:
        raise HTTPException(status_code=400, detail="No project is open.")

    try:
        get_db.get_connection()
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database lock error: {str(e)}")

    return project_path


def _get_las_full_path(project_path: str, vault_file_path: str) -> str:
    """Get absolute path to LAS file in vault."""
    try:
        return get_file_path(project_path, vault_file_path)
    except (ValueError, FileNotFoundError) as e:
        raise HTTPException(status_code=404, detail=f"Vault file not found: {e}")


def _commit_las(
    conn,
    project_path: str,
    request: CommitRequest,
    full_path: str,
    user_id: str,
    project_id: str,
) -> dict:
    """Commit LAS file to database."""
    result = parse_las_file(full_path)
    well_meta = result["well_metadata"]
    well_name = well_meta.get("WELL", "Unknown")

    # Create or reuse Well
    existing_well = conn.execute(
        "SELECT well_id FROM wells WHERE well_name = ? AND is_active = TRUE AND project_id = ?",
        [well_name, project_id],
    ).fetchone()

    if existing_well:
        well_id = existing_well[0]
    else:
        well_id = str(uuid.uuid4())
        conn.execute(
            """
            INSERT INTO wells (
                well_id, project_id, well_name, uwi, operator, field,
                country, date_loaded, loaded_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
        """,
            (
                well_id,
                project_id,
                well_name,
                well_meta.get("UWI"),
                well_meta.get("COMP"),
                well_meta.get("FLD"),
                well_meta.get("CTRY"),
                user_id,
            ),
        )

    # Create Dataset
    dataset_id = str(uuid.uuid4())
    file_rec = conn.execute(
        "SELECT file_id FROM vault_files WHERE file_path = ?",
        [request.vault_file_path],
    ).fetchone()
    file_id = file_rec[0] if file_rec else None

    base_dataset_name = get_unique_dataset_name(conn, well_id, "Raw LAS")
    conn.execute(
        """
        INSERT INTO datasets (
            dataset_id, well_id, dataset_name, dataset_type,
            source_file_id, date_loaded, loaded_by, depth_type
        ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, 'MD')
    """,
        (dataset_id, well_id, base_dataset_name, "LAS", file_id, user_id),
    )

    primary_depths = result["primary_depths"]
    curves_written = 0
    total_rows_written = 0

    conn.execute("BEGIN TRANSACTION")
    try:
        for curve in result["curves"]:
            mnemonic = curve["mnemonic_standard"] or curve["mnemonic_original"]
            mnemonic_orig = curve["mnemonic_original"]
            unit = curve["unit_original"]
            values = curve["data"]["values"]
            flags = curve["data"]["quality_flags"]

            point_count = len(values)
            depth_from = well_meta.get("STRT", 0)
            depth_to = well_meta.get("STOP", 0)
            curve_id = str(uuid.uuid4())

            conn.execute(
                """
                INSERT INTO curves (
                    curve_id, dataset_id, well_id, curve_name,
                    curve_name_original, curve_type, unit_original,
                    unit, depth_from, depth_to, point_count,
                    date_loaded, loaded_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
            """,
                (
                    curve_id,
                    dataset_id,
                    well_id,
                    mnemonic,
                    mnemonic_orig,
                    mnemonic,
                    unit,
                    unit,
                    depth_from,
                    depth_to,
                    point_count,
                    user_id,
                ),
            )

            # Bulk insert curve data
            data_map = {
                "curve_id": np.full(len(values), curve_id, dtype=object),
                "depth": primary_depths,
                "depth_original": primary_depths,
                "value": np.where(np.isnan(values), 0.0, values).astype(float),
                "value_original": np.where(np.isnan(values), 0.0, values).astype(float),
                "unit_original": np.full(len(values), unit, dtype=object),
                "quality_flag": flags,
            }

            temp_name = f"t_{uuid.uuid4().hex[:8]}"
            conn.register(temp_name, data_map)
            conn.execute(f"INSERT INTO curve_data SELECT * FROM {temp_name}")
            conn.unregister(temp_name)

            curves_written += 1
            total_rows_written += point_count

        conn.execute(
            "UPDATE vault_files SET well_id = ? WHERE file_path = ?",
            (well_id, request.vault_file_path),
        )
        conn.execute("COMMIT")
    except Exception as e:
        conn.execute("ROLLBACK")
        raise e

    # Audit log
    try:
        from database.audit import log_action

        log_action(
            conn,
            user_id=user_id,
            username="SYSTEM",
            action_type="load",
            object_type="well",
            object_id=well_id,
            object_name=well_name,
            description=f"Loaded LAS (lasio): {request.filename}",
        )
    except Exception:
        pass

    cleanup_empty_curves(conn)

    return {
        "status": "complete",
        "well_id": well_id,
        "stats": {
            "wells_created": 0 if existing_well else 1,
            "datasets_created": 1,
            "curves_written": curves_written,
            "rows_written": total_rows_written,
        },
    }


def _commit_csv(
    conn,
    request: CommitRequest,
    full_path: Path,
) -> dict:
    """Commit CSV formation tops to database."""
    with open(full_path, "r", encoding="utf-8") as f:
        csv_content = f.read()

    well_id = request.well_id
    if not well_id:
        wells = conn.execute(
            "SELECT well_id, well_name FROM wells WHERE is_active = TRUE LIMIT 1"
        ).fetchone()
        if not wells:
            raise HTTPException(status_code=400, detail="No wells found. Import a LAS file first.")
        well_id = wells[0]

    formation_col = request.formation_column
    depth_col = request.depth_column
    if not formation_col or not depth_col:
        raise HTTPException(status_code=400, detail="formation_column and depth_column required")

    result = import_formation_tops_csv(
        conn,
        well_id,
        csv_content,
        formation_col,
        depth_col,
        filename=request.filename,
        data_start_row=request.data_start_row,
        depth_unit=request.depth_unit,
        project_unit=request.project_unit,
    )

    if result["errors"]:
        raise HTTPException(status_code=400, detail=f"Import failed: {result['errors']}")

    return {
        "job_id": str(uuid.uuid4()),
        "message": f"Imported {result['imported']} tops",
        "imported": result["imported"],
        "vault_file_path": request.vault_file_path,
        "file_type": "formation_tops",
    }


@router.post("/commit")
def commit_load(request: CommitRequest):
    """Read LAS/CSV from vault, parse, and write to database."""
    project_path = _resolve_project(request.project_path)
    full_path = Path(project_path) / request.vault_file_path
    file_type = detect_file_type(str(full_path))

    conn = get_db.get_connection()
    project_row = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()
    project_id = project_row[0] if project_row else str(uuid.uuid4())
    user_row = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()
    user_id = user_row[0] if user_row else "SYSTEM"

    if file_type == "csv":
        return _commit_csv(conn, request, full_path)
    else:
        full_path_str = _get_las_full_path(project_path, request.vault_file_path)
        return _commit_las(conn, project_path, request, full_path_str, user_id, project_id)
