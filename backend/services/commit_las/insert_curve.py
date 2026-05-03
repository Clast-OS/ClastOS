"""Insert a single LAS curve and its data into the database."""
from __future__ import annotations

import uuid

from services.commit_helpers import bulk_insert_curve_data
from services.measurement_resolver import resolve_column


def insert_curve(
    conn, curve: dict, well_id: str, dataset_id: str,
    well_meta: dict, user_id: str, depths
) -> None:
    """Insert a single curve and its data."""
    mnemonic = curve["mnemonic_standard"] or curve["mnemonic_original"]
    values = curve["data"]["values"]
    flags = curve["data"]["quality_flags"]
    unit = curve["unit_original"]
    point_count = len(values)
    curve_id = str(uuid.uuid4())

    resolved = resolve_column(conn, mnemonic, dataset_type="las")
    auto_measurement = resolved["measurement"] if resolved.get("confidence", 0) >= 0.5 else None
    auto_source = "auto" if auto_measurement else None

    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, curve_type, unit_original, unit, depth_from, depth_to, point_count, date_loaded, loaded_by, measurement, measurement_source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, ?, ?)",
        (curve_id, dataset_id, well_id, mnemonic, curve["mnemonic_original"], mnemonic, unit, unit, well_meta.get("STRT", 0), well_meta.get("STOP", 0), point_count, user_id, auto_measurement, auto_source),
    )
    bulk_insert_curve_data(conn, curve_id, depths, values, flags, unit)
