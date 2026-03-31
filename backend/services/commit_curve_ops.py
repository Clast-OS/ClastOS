"""Curve insertion helpers for LAS commit."""
import uuid
from services.commit_helpers import bulk_insert_curve_data


def insert_curve(conn, curve: dict, well_id: str, dataset_id: str,
                 well_meta: dict, user_id: str, depths) -> None:
    """Insert a single curve and its data."""
    mnemonic = curve["mnemonic_standard"] or curve["mnemonic_original"]
    values = curve["data"]["values"]
    flags = curve["data"]["quality_flags"]
    unit = curve["unit_original"]
    point_count = len(values)
    curve_id = str(uuid.uuid4())

    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, date_loaded, loaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)",
        (curve_id, dataset_id, well_id, mnemonic, curve["mnemonic_original"], mnemonic, unit, unit, well_meta.get("STRT", 0), well_meta.get("STOP", 0), point_count, user_id),
    )
    bulk_insert_curve_data(conn, curve_id, depths, values, flags, unit)
