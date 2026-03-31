"""Formation tops CSV parser and validator."""
import csv
from io import StringIO
from typing import List, Tuple, Dict, Any


def parse_csv_rows(csv_content: str, depth_column: str, formation_column: str, data_start_row: int = 2) -> Dict[str, Any]:
    """Parse CSV content and validate required columns."""
    lines = csv_content.strip().split('\n')
    if len(lines) < data_start_row:
        return {"parsed": [], "errors": ["CSV has insufficient rows"]}
    header_line = lines[0]
    data_lines = lines[data_start_row - 1:]
    csv_text = '\n'.join([header_line] + data_lines)
    reader = csv.DictReader(StringIO(csv_text))
    rows = list(reader)
    if not rows:
        return {"parsed": [], "errors": ["No data rows found in CSV"]}
    depth_col_key = None
    formation_col_key = None
    for key in rows[0].keys():
        if key.strip().lower() == depth_column.lower():
            depth_col_key = key
        if key.strip().lower() == formation_column.lower():
            formation_col_key = key
    if not depth_col_key:
        return {"parsed": [], "errors": [f"Depth column '{depth_column}' not found"]}
    if not formation_col_key:
        return {"parsed": [], "errors": [f"Formation column '{formation_column}' not found"]}
    parsed = []
    for i, row in enumerate(rows, start=2):
        try:
            depth = float(row[depth_col_key].strip())
            formation = row[formation_col_key].strip()
            if depth <= 0:
                return {"parsed": [], "errors": [f"Row {i}: Invalid depth {depth}"]}
            if not formation:
                return {"parsed": [], "errors": [f"Row {i}: Missing formation name"]}
            parsed.append((depth, formation, row))
        except ValueError as e:
            return {"parsed": [], "errors": [f"Row {i}: {e}"]}
    if not parsed:
        return {"parsed": [], "errors": ["No valid rows after parsing"]}
    return {"parsed": parsed, "errors": [], "rows": rows}


def parse_additional_columns(rows: List[Dict[str, Any]], parsed: List[Tuple[float, str, Dict]], additional_columns: Dict[str, str]) -> List[Dict[str, Any]]:
    """Parse additional columns from CSV rows."""
    if not additional_columns:
        return []
    curves = []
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
        curves.append({"name": csv_col_name.upper()[:20], "type": "float" if is_float else "text", "values": values, "csv_col_key": csv_col_key})
    return curves
