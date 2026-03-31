"""Formation tops import service — writes to dataset+curves model."""
import uuid
from typing import Dict, List, Optional, Any
import duckdb
from services.dataset_naming import get_unique_dataset_name, convert_depth
from services.csv_parser import parse_csv_rows, parse_additional_columns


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
    """Import formation tops CSV into dataset+curves model."""
    result = parse_csv_rows(csv_content, depth_column, formation_column, data_start_row)
    if result["errors"]:
        return {"imported": 0, "errors": result["errors"]}

    parsed = result["parsed"]
    rows = result.get("rows", [])
    dataset_name = get_unique_dataset_name(conn, well_id, "Formation Tops")
    dataset_id = str(uuid.uuid4())
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_type, date_loaded, loaded_by, is_active) VALUES (?, ?, ?, 'formation_tops', 'MD', CURRENT_TIMESTAMP, ?, TRUE)", [dataset_id, well_id, dataset_name, user_id])

    dept_curve_id = str(uuid.uuid4())
    min_depth = min(p[0] for p in parsed)
    max_depth = max(p[0] for p in parsed)
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by, is_active) VALUES (?, ?, ?, 'DEPT', 'float', 'm', ?, ?, ?, CURRENT_TIMESTAMP, ?, TRUE)", [dept_curve_id, dataset_id, well_id, min_depth, max_depth, len(parsed), user_id])

    tops_curve_id = str(uuid.uuid4())
    conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by, is_active) VALUES (?, ?, ?, 'TOPS', 'text', 'text', ?, ?, ?, CURRENT_TIMESTAMP, ?, TRUE)", [tops_curve_id, dataset_id, well_id, min_depth, max_depth, len(parsed), user_id])

    for depth, _, _ in parsed:
        stored_depth = convert_depth(depth, depth_unit, project_unit)
        conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'm', 0)", [dept_curve_id, stored_depth, depth, stored_depth, depth])

    for depth, formation, _ in parsed:
        conn.execute("INSERT INTO text_curve_data (curve_id, depth, value, quality_flag) VALUES (?, ?, ?, 0)", [tops_curve_id, depth, formation])

    additional_curves = parse_additional_columns(rows, parsed, additional_columns or {})
    for curve_info in additional_curves:
        curve_id = str(uuid.uuid4())
        conn.execute("INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, date_loaded, loaded_by, is_active) VALUES (?, ?, ?, ?, ?, 'm', ?, ?, ?, CURRENT_TIMESTAMP, ?, TRUE)", [curve_id, dataset_id, well_id, curve_info["name"], curve_info["type"], min_depth, max_depth, len(parsed), user_id])
        if curve_info["type"] == "float":
            for i, (depth, _, _) in enumerate(parsed):
                val = curve_info["values"][i]
                if val:
                    stored_depth = convert_depth(depth, depth_unit, project_unit)
                    conn.execute("INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, ?, ?, ?, ?, 'm', 0)", [curve_id, stored_depth, depth, float(val), float(val)])
        else:
            for i, (depth, _, _) in enumerate(parsed):
                val = curve_info["values"][i]
                stored_depth = convert_depth(depth, depth_unit, project_unit)
                conn.execute("INSERT INTO text_curve_data (curve_id, depth, value, quality_flag) VALUES (?, ?, ?, 0)", [curve_id, stored_depth, val])

    return {"imported": len(parsed), "errors": []}
