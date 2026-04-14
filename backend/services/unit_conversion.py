"""Layer 6.5 — unit conversion service.

Converts a numeric value from a source unit to the canonical unit for a
given measurement, using the `quantity_units` catalog seeded in
seed_pwls.py.

Design:
- The catalog stores `conversions` as a JSON dict `{unit: factor_to_canonical}`.
- A value `v` in unit `u` becomes `v * conversions[u]` in `canonical_unit`.
- Units are matched case-insensitively after stripping whitespace.
- If the unit is unknown OR the measurement has no `quantity` link, the
  value passes through unchanged and `converted=False` is reported so
  callers can flag the row in `quality_flag`.

Pure module — no FastAPI imports. Used by `/import/commit` and (later)
the LAS loader.
"""
from __future__ import annotations

import json
from functools import lru_cache
from typing import Any, Dict, Optional, Tuple


def _norm_unit(unit: Optional[str]) -> Optional[str]:
    if unit is None:
        return None
    return "".join(str(unit).strip().lower().split())


@lru_cache(maxsize=512)
def _measurement_quantity(
    conn_id: int, measurement: str
) -> Tuple[Optional[str], Optional[str]]:
    """Lookup quantity class + canonical unit for a measurement."""
    # cache key includes conn id so switching projects does not leak values
    from database.connection import get_db
    conn = get_db.get_connection()
    row = conn.execute(
        """
        SELECT p.quantity_type, m.canonical_unit
          FROM measurement_pwls_map m
          LEFT JOIN pwls_properties p ON LOWER(p.property_name) = LOWER(m.pwls_name)
         WHERE m.internal_code = ?
         LIMIT 1
        """,
        [measurement],
    ).fetchone()
    return (row[0], row[1]) if row else (None, None)


def convert_value(
    conn,
    value: Any,
    *,
    measurement: Optional[str],
    source_unit: Optional[str],
) -> Dict[str, Any]:
    """Convert one scalar into the measurement's canonical unit."""
    if value is None:
        return {
            "value": None,
            "canonical_unit": None,
            "converted": False,
            "factor": None,
        }
    if not measurement:
        return {
            "value": value,
            "canonical_unit": None,
            "converted": False,
            "factor": None,
        }

    quantity, canonical_unit = _measurement_quantity(id(conn), measurement)
    if not quantity:
        return {
            "value": value,
            "canonical_unit": canonical_unit,
            "converted": False,
            "factor": None,
        }

    row = conn.execute(
        """
        SELECT canonical_unit, conversions_json
          FROM quantity_units
         WHERE quantity_name = ?
         LIMIT 1
        """,
        [quantity],
    ).fetchone()
    if not row:
        return {
            "value": value,
            "canonical_unit": canonical_unit,
            "converted": False,
            "factor": None,
        }

    q_canonical, conversions_json = row
    canonical_unit = canonical_unit or q_canonical
    if not source_unit:
        return {
            "value": value,
            "canonical_unit": canonical_unit,
            "converted": False,
            "factor": None,
        }

    try:
        conversions = json.loads(conversions_json or "{}")
    except Exception:
        conversions = {}
    key = _norm_unit(source_unit)
    factor = conversions.get(key) if key else None
    if factor is None:
        return {
            "value": value,
            "canonical_unit": canonical_unit,
            "converted": False,
            "factor": None,
        }
    try:
        return {
            "value": float(value) * float(factor),
            "canonical_unit": canonical_unit,
            "converted": True,
            "factor": float(factor),
        }
    except Exception:
        return {
            "value": value,
            "canonical_unit": canonical_unit,
            "converted": False,
            "factor": None,
        }
