"""Formation tops service - business logic layer with DuckDB access."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Dict, List, Optional

import duckdb

from database.connection import get_db
from loaders.formation_tops_parser import (
    FormationTopRecord,
    ParseResult,
    parse_formation_tops_csv,
    validate_records,
)


def import_formation_tops(
    project_id: str,
    well_id: str,
    records: List[FormationTopRecord],
    interpreter_id: str,
) -> dict:
    """
    Import validated formation top records into the database.

    Returns: { imported: int, errors: List[str] }
    """
    with get_db.locked_connection() as conn:
        imported = 0
        errors: List[str] = []

        # Delete existing tops for this well to prevent duplicates on re-import
        conn.execute("DELETE FROM formation_tops WHERE well_id = ?", [well_id])

        for record in records:
            if record.errors:
                errors.append(f"{record.well_name}/{record.formation_name}: {record.errors}")
                continue
            
            top_id = str(uuid.uuid4())
            today = date.today().isoformat()
            
            try:
                conn.execute(
                    """
                    INSERT INTO formation_tops (
                        top_id, well_id, formation_name, top_depth_md, base_depth_md,
                        group_name, lithology, confidence, method, notes,
                        interpreter, interpretation_date, is_active
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)
                    """,
                    [
                        top_id,
                        well_id,
                        record.formation_name,
                        record.top_depth,
                        record.base_depth,
                        record.group_name,
                        record.lithology,
                        record.confidence,
                        record.method,
                        record.notes,
                        interpreter_id,
                        today,
                    ],
                )
                imported += 1
            except Exception as e:
                errors.append(f"{record.formation_name}: {e}")
        
        return {"imported": imported, "errors": errors}


def get_formation_tops_for_well(project_id: str, well_id: str) -> List[dict]:
    """Get all active formation tops for a well."""
    with get_db.locked_connection() as conn:
        rows = conn.execute(
            """
            SELECT top_id, formation_name, top_depth_md, base_depth_md,
                   group_name, lithology, confidence, method, notes,
                   interpretation_date
            FROM formation_tops
            WHERE well_id = ? AND is_active = TRUE
            ORDER BY top_depth_md ASC
            """,
            [well_id],
        ).fetchall()
    
    return [
        {
            "top_id": row[0],
            "formation_name": row[1],
            "top_depth_md": row[2],
            "base_depth_md": row[3],
            "group_name": row[4],
            "lithology": row[5],
            "confidence": row[6],
            "method": row[7],
            "notes": row[8],
            "interpretation_date": row[9],
        }
        for row in rows
    ]


def get_all_formations_for_project(project_id: str) -> List[dict]:
    """Get all unique formation names for the project (for crossplot filter)."""
    with get_db.locked_connection() as conn:
        rows = conn.execute(
            """
            SELECT DISTINCT formation_name, group_name
            FROM formation_tops
            WHERE is_active = TRUE
            ORDER BY formation_name
            """,
        ).fetchall()
    
    return [
        {"formation_name": row[0], "group_name": row[1]}
        for row in rows
    ]


def delete_formation_top(project_id: str, top_id: str) -> bool:
    """Soft delete a formation top (set is_active = FALSE)."""
    with get_db.locked_connection() as conn:
        result = conn.execute(
            "UPDATE formation_tops SET is_active = FALSE WHERE top_id = ?",
            [top_id],
        )
        
        return result.rowcount > 0


def get_well_name_to_id_map(conn: duckdb.DuckDBPyConnection, project_id: str) -> Dict[str, str]:
    """Build a map of well_name -> well_id for validation."""
    rows = conn.execute("SELECT well_name, well_id FROM wells").fetchall()
    return {row[0]: row[1] for row in rows}


def get_well_depth_ranges(conn: duckdb.DuckDBPyConnection, project_id: str) -> Dict[str, tuple]:
    """Build a map of well_id -> (min_depth, max_depth)."""
    rows = conn.execute(
        """
        SELECT well_id, MIN(depth), MAX(depth)
        FROM curve_data
        GROUP BY well_id
        """
    ).fetchall()
    
    return {row[0]: (row[1], row[2]) for row in rows if row[1] is not None}


def parse_and_validate(
    project_id: str,
    csv_content: str,
    column_mapping: Optional[dict] = None,
    default_well_name: Optional[str] = None,
) -> tuple[List[FormationTopRecord], List[str]]:
    """
    Parse CSV and validate against database state.
    
    Returns: (valid_records, all_errors)
    """
    # Parse CSV
    parse_result = parse_formation_tops_csv(csv_content, column_mapping, default_well_name)
    
    if parse_result.errors:
        return [], parse_result.errors
    
    # Get validation data
    with get_db.locked_connection() as conn:
        well_map = get_well_name_to_id_map(conn, project_id)
        depth_ranges = get_well_depth_ranges(conn, project_id)
    
    # Validate records
    validated = validate_records(parse_result.records, well_map, depth_ranges)
    
    # Collect all errors
    all_errors = []
    valid_records = []
    for record in validated:
        if record.errors:
            all_errors.extend(record.errors)
        else:
            # Look up well_id
            record.well_name  # Already validated to exist
            valid_records.append(record)
    
    return valid_records, all_errors
