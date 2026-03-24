"""Formation tops CSV parser - pure function, no DB access."""

import csv
import uuid
from dataclasses import dataclass, field
from datetime import date
from typing import Dict, List, Optional
from io import StringIO


VALID_CONFIDENCE = {"high", "medium", "low"}


@dataclass
class FormationTopRecord:
    """Parsed formation top record."""
    well_name: str
    formation_name: str
    top_depth: float
    base_depth: Optional[float] = None
    group_name: Optional[str] = None
    lithology: Optional[str] = None
    confidence: str = "medium"
    method: Optional[str] = None
    notes: Optional[str] = None
    errors: List[str] = field(default_factory=list)


@dataclass
class ParseResult:
    """Result of parsing formation tops CSV."""
    records: List[FormationTopRecord] = field(default_factory=list)
    errors: List[str] = field(default_factory=list)
    warnings: List[str] = field(default_factory=list)


def parse_formation_tops_csv(
    content: str,
    column_mapping: Optional[Dict[str, str]] = None,
    default_well_name: Optional[str] = None,
) -> ParseResult:
    """
    Parse CSV content into formation top records.
    
    Supports multiple CSV formats:
    - Primary: well_name, formation_name, top_depth, base_depth, group_name, ...
    - LAS-style: WELL_NAME, FORMATION, DEPTH, GROUP, ...
    """
    result = ParseResult()
    
    if not content.strip():
        result.errors.append("Empty CSV content")
        return result
    
    # Default column mapping
    default_mapping = {
        "well_name": "well_name",
        "well": "well_name",
        "wellname": "well_name",
        "formation_name": "formation_name",
        "formation": "formation_name",
        "top_depth": "top_depth",
        "depth": "top_depth",
        "top": "top_depth",
        "base_depth": "base_depth",
        "base": "base_depth",
        "group_name": "group_name",
        "group": "group_name",
        "lithology": "lithology",
        "lith": "lithology",
        "confidence": "confidence",
        "method": "method",
        "notes": "notes",
    }
    
    mapping = column_mapping or default_mapping
    # Create reverse mapping: CSV column name (normalized) -> internal field name
    # Frontend sends: {"formation_name": "TOP", "top_depth": "MD_M"}
    # We need: {"top": "formation_name", "md_m": "top_depth"}
    normalized_mapping = {v.lower().strip(): k for k, v in mapping.items()}
    
    try:
        reader = csv.DictReader(StringIO(content))
    except Exception as e:
        result.errors.append(f"Failed to parse CSV: {e}")
        return result
    
    rows = list(reader)
    if not rows:
        result.errors.append("No data rows found in CSV")
        return result
    
    # Get column headers and normalize
    headers = [h.strip().lower() for h in rows[0].keys()]
    
    # Find which CSV column maps to each field
    # Note: row keys keep original case, so we store the original CSV column name
    field_cols: Dict[str, str] = {}
    for csv_col in headers:
        # csv_col is already normalized (lowercase)
        if csv_col in normalized_mapping:
            # Store the original case column name (we need to look it up in rows)
            # Get the original case from the first row's keys
            original_col = next((k for k in rows[0].keys() if k.strip().lower() == csv_col), csv_col)
            field_cols[normalized_mapping[csv_col]] = original_col
    
    # Validate required columns exist
    required = ["formation_name", "top_depth"]
    for req in required:
        if req not in field_cols:
            result.errors.append(f"Missing required column: {req}")
            return result
    
    # Check if well_name is in the CSV, otherwise use default
    has_well_name_column = "well_name" in field_cols
    if not has_well_name_column and not default_well_name:
        result.errors.append("CSV has no well_name column. Please select a well to assign these tops to.")
        return result
    
    # Parse each row
    for row_num, row in enumerate(rows, start=2):
        record = _parse_row(row, field_cols, row_num, default_well_name)
        if record.errors:
            result.errors.extend(record.errors)
        else:
            result.records.append(record)
    
    return result


def _parse_row(
    row: Dict[str, str],
    field_cols: Dict[str, str],
    row_num: int,
    default_well_name: Optional[str] = None
) -> FormationTopRecord:
    """Parse a single CSV row into a FormationTopRecord."""
    errors: List[str] = []
    
    # Get well_name (from CSV or default)
    well_name = row.get(field_cols.get("well_name", ""), "").strip()
    if not well_name:
        well_name = default_well_name or ""
    
    # Required: formation_name
    formation_name = row.get(field_cols.get("formation_name", ""), "").strip()
    if not formation_name:
        errors.append(f"Row {row_num}: Missing formation_name")
    
    # Required: top_depth
    top_depth_str = row.get(field_cols.get("top_depth", ""), "").strip()
    try:
        top_depth = float(top_depth_str) if top_depth_str else None
        if top_depth is None or top_depth <= 0:
            errors.append(f"Row {row_num}: Invalid top_depth '{top_depth_str}'")
            top_depth = None
    except ValueError:
        errors.append(f"Row {row_num}: Invalid top_depth '{top_depth_str}'")
        top_depth = None
    
    # Optional: base_depth
    base_depth_str = row.get(field_cols.get("base_depth", ""), "").strip()
    base_depth: Optional[float] = None
    if base_depth_str:
        try:
            base_depth = float(base_depth_str)
            if base_depth and top_depth and base_depth <= top_depth:
                errors.append(f"Row {row_num}: base_depth must be > top_depth")
                base_depth = None
        except ValueError:
            errors.append(f"Row {row_num}: Invalid base_depth '{base_depth_str}'")
    
    # Optional: group_name
    group_name = row.get(field_cols.get("group_name", ""), "").strip() or None
    
    # Optional: lithology
    lithology = row.get(field_cols.get("lithology", ""), "").strip() or None
    
    # Optional: confidence (validate enum)
    confidence = row.get(field_cols.get("confidence", ""), "").strip().lower() or "medium"
    if confidence not in VALID_CONFIDENCE:
        errors.append(f"Row {row_num}: Invalid confidence '{confidence}', using 'medium'")
        confidence = "medium"
    
    # Optional: method
    method = row.get(field_cols.get("method", ""), "").strip() or None
    
    # Optional: notes
    notes = row.get(field_cols.get("notes", ""), "").strip() or None
    
    return FormationTopRecord(
        well_name=well_name or "",
        formation_name=formation_name,
        top_depth=top_depth or 0.0,
        base_depth=base_depth,
        group_name=group_name,
        lithology=lithology,
        confidence=confidence,
        method=method,
        notes=notes,
        errors=errors
    )


def validate_records(
    records: List[FormationTopRecord],
    known_wells: Dict[str, str],  # well_name -> well_id
    well_depth_ranges: Dict[str, tuple[float, float]]  # well_id -> (min_depth, max_depth)
) -> List[FormationTopRecord]:
    """
    Validate parsed records against database state.
    Adds errors for missing wells and out-of-range depths.
    """
    validated = []
    
    for record in records:
        # Check well exists
        well_id = known_wells.get(record.well_name)
        if not well_id:
            record.errors.append(f"Unknown well: {record.well_name}")
        
        # Check depth range if well known
        if well_id and well_id in well_depth_ranges:
            min_d, max_d = well_depth_ranges[well_id]
            if record.top_depth < min_d or record.top_depth > max_d:
                record.errors.append(
                    f"Depth {record.top_depth} outside well range [{min_d}, {max_d}]"
                )
            if record.base_depth:
                if record.base_depth < min_d or record.base_depth > max_d:
                    record.errors.append(
                        f"Base depth {record.base_depth} outside well range [{min_d}, {max_d}]"
                    )
        
        validated.append(record)
    
    return validated
