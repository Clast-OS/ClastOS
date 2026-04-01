"""Database lookups used by the LAS loader (null registry, curve ranges, aliases)."""
from typing import Dict, Any, List


def get_common_nulls() -> List[float]:
    """Get common null values from database or defaults."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute("SELECT value FROM null_value_registry").fetchall()
        return [r[0] for r in rows]
    except Exception:
        return [-999.25, -999.0, 1e30, -1e30]


def get_curve_ranges() -> Dict[str, Dict[str, float]]:
    """Get physical ranges for curve types from database or defaults."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute("SELECT curve_type, min_physical, max_physical FROM curve_type_ranges").fetchall()
        return {r[0]: {"min": r[1], "max": r[2]} for r in rows}
    except Exception:
        return {"GR": {"min": 0, "max": 500}}


def get_alias_map() -> Dict[str, Dict[str, Any]]:
    """Get alias mapping from database or defaults."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute("SELECT original_name, standard_mnemonic, pwls_property_id, pwls_tool_class FROM aliases").fetchall()
        return {r[0].upper(): {"mnemonic": r[1], "id": r[2], "class": r[3]} for r in rows}
    except Exception:
        return {"GAMMA": {"mnemonic": "GR", "id": "123", "class": "nuclear"}, "DEPT": {"mnemonic": "DEPTH", "id": None, "class": None}}
