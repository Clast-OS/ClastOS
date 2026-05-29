"""Seed the internal measurement bridge tables."""
from __future__ import annotations

import json
import uuid

from .curve_health_seed import CURVE_HEALTH_SEED
from .lab_column_alias_seed import LAB_COLUMN_ALIAS_SEED
from .measurement_pwls_seed import MEASUREMENT_PWLS_SEED
from .quantity_units_seed import QUANTITY_UNITS_SEED
from .utils import norm, populated


def seed_internal_vocabulary(conn) -> None:
    if not populated(conn, "measurement_pwls_map", 10):
        for internal_code, pwls_name, canonical_unit in MEASUREMENT_PWLS_SEED:
            row = conn.execute(
                "SELECT property_id, description FROM pwls_properties WHERE LOWER(property_name) = LOWER(?) LIMIT 1",
                [pwls_name],
            ).fetchone()
            conn.execute(
                """
                INSERT OR REPLACE INTO measurement_pwls_map (
                    internal_code, pwls_name, pwls_guid, canonical_unit, source, description
                ) VALUES (?, ?, ?, ?, 'seed', ?)
                """,
                [internal_code, pwls_name, row[0] if row else None, canonical_unit, row[1] if row else None],
            )
    if not populated(conn, "quantity_units", 5):
        for quantity_name, canonical_unit, legal_units, conversions in QUANTITY_UNITS_SEED:
            conn.execute(
                """
                INSERT OR REPLACE INTO quantity_units (
                    quantity_name, canonical_unit, legal_units_json, conversions_json
                ) VALUES (?, ?, ?, ?)
                """,
                [quantity_name, canonical_unit, json.dumps(legal_units), json.dumps({k.lower(): v for k, v in conversions.items()})],
            )
    if not populated(conn, "curve_health_defaults", 5):
        for measurement, coverage, min_count, low, high in CURVE_HEALTH_SEED:
            conn.execute(
                """
                INSERT OR REPLACE INTO curve_health_defaults (
                    measurement, min_coverage_pct, min_non_null_count, min_value, max_value
                ) VALUES (?, ?, ?, ?, ?)
                """,
                [measurement, coverage, min_count, low, high],
            )
    if populated(conn, "lab_column_aliases", 10):
        return
    for raw_name, measurement, unit, dataset_type, vendor in LAB_COLUMN_ALIAS_SEED:
        row = conn.execute(
            "SELECT pwls_guid FROM measurement_pwls_map WHERE internal_code = ?",
            [measurement],
        ).fetchone()
        conn.execute(
            """
            INSERT INTO lab_column_aliases (
                id, raw_name, raw_name_norm, measurement, pwls_guid,
                canonical_unit, lab_vendor, dataset_type, source, confidence, uses_count
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'seed', 1.0, 1)
            """,
            [str(uuid.uuid4()), raw_name, norm(raw_name), measurement, row[0] if row else None, unit, vendor, dataset_type],
        )
