"""Formation CSV commit service."""
import uuid
from typing import Dict, Any, Optional
from services.dataset_import_service import import_formation_tops_csv
from vault.vault import get_file_path


def commit_formation_csv(
    conn, project_path: str, vault_file_path: str, filename: str,
    well_id: Optional[str], formation_column: str, depth_column: str,
    data_start_row: int, depth_unit: str, project_unit: str,
) -> Dict[str, Any]:
    """Parse formation tops CSV and write to database."""
    full_path = get_file_path(project_path, vault_file_path)

    if not well_id:
        wells = conn.execute("SELECT well_id, well_name FROM wells WHERE is_active = TRUE LIMIT 1").fetchone()
        if not wells:
            raise ValueError("No wells found. Import a LAS file first.")
        well_id = wells[0]

    if not formation_column or not depth_column:
        raise ValueError("formation_column and depth_column required")

    with open(full_path, "r", encoding="utf-8") as f:
        csv_content = f.read()

    result = import_formation_tops_csv(
        conn, well_id, csv_content, formation_column, depth_column,
        filename=filename, data_start_row=data_start_row,
        depth_unit=depth_unit, project_unit=project_unit,
    )

    if result["errors"]:
        raise ValueError(f"Import failed: {result['errors']}")

    return {
        "job_id": str(uuid.uuid4()),
        "message": f"Imported {result['imported']} tops",
        "imported": result["imported"],
        "vault_file_path": vault_file_path,
        "file_type": "formation_tops",
    }
