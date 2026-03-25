"""Dataset import service - writes formation tops to dataset+curves model."""

import csv
import uuid
from io import StringIO
from typing import Dict, List, Optional, Any

import duckdb

from database.connection import get_db


def get_unique_dataset_name(
    conn: duckdb.DuckDBPyConnection,
    well_id: str,
    base_name: str
) -> str:
    """
    Returns base_name if unique for this well.
    Otherwise returns base_name_2, base_name_3, etc.
    Never overwrites an existing dataset.
    """
    rows = conn.execute(
        "SELECT dataset_name FROM datasets "
        "WHERE well_id = ? AND dataset_name LIKE ?",
        [well_id, f"{base_name}%"]
    ).fetchall()

    existing = {r[0] for r in rows}

    if base_name not in existing:
        return base_name

    counter = 2
    while True:
        candidate = f"{base_name}_{counter}"
        if candidate not in existing:
            return candidate
        counter += 1


def convert_depth(
    depth: float,
    from_unit: str,
    to_unit: str
) -> float:
    """Convert depth between ft and m."""
    if from_unit == to_unit:
        return depth
    if from_unit == 'ft' and to_unit == 'm':
        return depth * 0.3048
    if from_unit == 'm' and to_unit == 'ft':
        return depth / 0.3048
    return depth  # unknown units — store as-is


def import_formation_tops_csv(
    conn: duckdb.DuckDBPyConnection,
    well_id: str,
    csv_content: str,
    formation_column: str,
    depth_column: str,
    additional_columns: Optional[Dict[str, str]] = None,
    filename: str = "imported.csv",
    user_id: str = "SYSTEM",
    data_start_row: int = 2,
    depth_unit: str = 'm',
    project_unit: str = 'm',
) -> Dict[str, Any]:
    """
    Import formation tops CSV into dataset+curves model.

    Args:
        data_start_row: 1-indexed row where data starts (2 = row after headers, 3 = skip units row)
        depth_unit: Unit of depth values in the CSV ('ft' or 'm')
        project_unit: Unit of depth for the project ('ft' or 'm')

    Returns: {"imported": int, "errors": List[str]}
    """
    lines = csv_content.strip().split('\n')
    if len(lines) < data_start_row:
        return {"imported": 0, "errors": ["CSV has insufficient rows"]}

    # Reconstruct CSV with header + data rows only (skip units row if present)
    header_line = lines[0]
    data_lines = lines[data_start_row - 1:]  # data_start_row is 1-indexed
    csv_text = '\n'.join([header_line] + data_lines)

    reader = csv.DictReader(StringIO(csv_text))
    rows = list(reader)

    if not rows:
        return {"imported": 0, "errors": ["No data rows found in CSV"]}

    # Get original column name for depth (case-sensitive lookup)
    depth_col_key = None
    formation_col_key = None
    for key in rows[0].keys():
        if key.strip().lower() == depth_column.lower():
            depth_col_key = key
        if key.strip().lower() == formation_column.lower():
            formation_col_key = key

    if not depth_col_key:
        return {"imported": 0, "errors": [f"Depth column '{depth_column}' not found"]}
    if not formation_col_key:
        return {"imported": 0, "errors": [f"Formation column '{formation_column}' not found"]}

    # Parse rows
    parsed = []
    for i, row in enumerate(rows, start=2):
        try:
            depth = float(row[depth_col_key].strip())
            formation = row[formation_col_key].strip()
            if depth <= 0:
                return {"imported": 0, "errors": [f"Row {i}: Invalid depth {depth}"]}
            if not formation:
                return {"imported": 0, "errors": [f"Row {i}: Missing formation name"]}
            parsed.append((depth, formation, row))
        except ValueError as e:
            return {"imported": 0, "errors": [f"Row {i}: {e}"]}

    if not parsed:
        return {"imported": 0, "errors": ["No valid rows after parsing"]}

    # Create dataset with unique name
    dataset_name = get_unique_dataset_name(conn, well_id, "Formation Tops")
    dataset_id = str(uuid.uuid4())
    conn.execute("""
        INSERT INTO datasets (
            dataset_id, well_id, dataset_name, dataset_type,
            depth_type, date_loaded, loaded_by, is_active
        ) VALUES (?, ?, ?, 'formation_tops', 'MD',
                  CURRENT_TIMESTAMP, ?, TRUE)
    """, [dataset_id, well_id, dataset_name, user_id])

    # Create DEPT curve
    dept_curve_id = str(uuid.uuid4())
    min_depth = min(p[0] for p in parsed)
    max_depth = max(p[0] for p in parsed)
    conn.execute("""
        INSERT INTO curves (
            curve_id, dataset_id, well_id, curve_name, curve_type,
            unit, depth_from, depth_to, point_count,
            date_loaded, loaded_by, is_active
        ) VALUES (?, ?, ?, 'DEPT', 'float', 'm', ?, ?, ?,
                  CURRENT_TIMESTAMP, ?, TRUE)
    """, [dept_curve_id, dataset_id, well_id, min_depth, max_depth,
          len(parsed), user_id])

    # Create TOPS curve
    tops_curve_id = str(uuid.uuid4())
    conn.execute("""
        INSERT INTO curves (
            curve_id, dataset_id, well_id, curve_name, curve_type,
            unit, depth_from, depth_to, point_count,
            date_loaded, loaded_by, is_active
        ) VALUES (?, ?, ?, 'TOPS', 'text', 'text', ?, ?, ?,
                  CURRENT_TIMESTAMP, ?, TRUE)
    """, [tops_curve_id, dataset_id, well_id, min_depth, max_depth,
          len(parsed), user_id])

    # Insert curve_data for DEPT with unit conversion
    for depth, _, _ in parsed:
        stored_depth = convert_depth(depth, depth_unit, project_unit)
        conn.execute("""
            INSERT INTO curve_data (
                curve_id, depth, depth_original, value, value_original,
                unit_original, quality_flag
            ) VALUES (?, ?, ?, ?, ?, 'm', 0)
        """, [dept_curve_id, stored_depth, depth, stored_depth, depth])

    # Insert text_curve_data for TOPS
    for depth, formation, _ in parsed:
        conn.execute("""
            INSERT INTO text_curve_data (
                curve_id, depth, value, quality_flag
            ) VALUES (?, ?, ?, 0)
        """, [tops_curve_id, depth, formation])

    # Handle additional columns
    if additional_columns:
        for internal_name, csv_col_name in additional_columns.items():
            if internal_name in ("formation_name", "top_depth"):
                continue

            csv_col_key = None
            for key in rows[0].keys():
                if key.strip().lower() == csv_col_name.lower():
                    csv_col_key = key
                    break

            if not csv_col_key:
                continue

            # Detect if values are all numeric
            is_float = True
            values = []
            for _, _, row in parsed:
                val = row.get(csv_col_key, "").strip()
                values.append(val)
                if val:
                    try:
                        float(val)
                    except ValueError:
                        is_float = False

            curve_id = str(uuid.uuid4())
            curve_name = csv_col_name.upper()[:20]
            curve_type = "float" if is_float else "text"

            conn.execute("""
                INSERT INTO curves (
                    curve_id, dataset_id, well_id, curve_name, curve_type,
                    unit, depth_from, depth_to, point_count,
                    date_loaded, loaded_by, is_active
                ) VALUES (?, ?, ?, ?, ?, 'm', ?, ?, ?,
                          CURRENT_TIMESTAMP, ?, TRUE)
            """, [curve_id, dataset_id, well_id, curve_name, curve_type,
                  min_depth, max_depth, len(parsed), user_id])

            if is_float:
                for i, (depth, _, _) in enumerate(parsed):
                    val = values[i]
                    if val:
                        stored_depth = convert_depth(depth, depth_unit, project_unit)
                        conn.execute("""
                            INSERT INTO curve_data (
                                curve_id, depth, depth_original, value,
                                value_original, unit_original, quality_flag
                            ) VALUES (?, ?, ?, ?, ?, 'm', 0)
                        """, [curve_id, stored_depth, depth, float(val), float(val)])
            else:
                for i, (depth, _, _) in enumerate(parsed):
                    val = values[i]
                    stored_depth = convert_depth(depth, depth_unit, project_unit)
                    conn.execute("""
                        INSERT INTO text_curve_data (
                            curve_id, depth, value, quality_flag
                        ) VALUES (?, ?, ?, 0)
                    """, [curve_id, stored_depth, val])

    return {"imported": len(parsed), "errors": []}
