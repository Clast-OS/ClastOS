"""Shared helpers for commit operations."""
import uuid
import logging

logger = logging.getLogger(__name__)
import numpy as np
from typing import Optional, Tuple


def bulk_insert_curve_data(conn, curve_id: str, depths, values, flags, unit: str, depths_original=None) -> None:
    """Bulk insert curve data using DuckDB's register/unregister."""
    raw = depths if depths_original is None else depths_original
    data_map = {
        "curve_id": np.full(len(values), curve_id, dtype=object),
        "depth": depths,
        "depth_original": raw,
        "value": np.where(np.isnan(values), 0.0, values).astype(float),
        "value_original": values.astype(float),
        "unit_original": np.full(len(values), unit, dtype=object),
        "quality_flag": flags,
    }
    temp_name = f"t_{uuid.uuid4().hex[:8]}"
    conn.register(temp_name, data_map)
    conn.execute(
        "INSERT INTO curve_data "
        "(curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) "
        f"SELECT curve_id, depth, depth_original, value, value_original, unit_original, quality_flag FROM {temp_name}"
    )
    conn.unregister(temp_name)
    from services.project_coverage import invalidate_coverage_intervals
    invalidate_coverage_intervals()


def get_commit_context(conn) -> Tuple[str, str]:
    """Get project_id and user_id from database."""
    project_row = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()
    project_id = project_row[0] if project_row else str(uuid.uuid4())
    user_row = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()
    user_id = user_row[0] if user_row else "SYSTEM"
    return project_id, user_id


def log_las_load(conn, user_id: str, well_id: str, well_name: str, filename: str) -> None:
    """Write audit log entry for LAS load."""
    try:
        from database.audit import log_action
        log_action(
            conn, user_id=user_id, username="SYSTEM", action_type="load",
            object_type="well", object_id=well_id, object_name=well_name,
            description=f"Loaded LAS (lasio): {filename}",
        )
    except Exception as exc:
        logger.warning("LAS load audit log failed for well %s: %s", well_id, exc)


def log_dlis_load(conn, user_id: str, well_id: str, well_name: str, filename: str) -> None:
    """Write audit log entry for DLIS load."""
    try:
        from database.audit import log_action
        log_action(
            conn, user_id=user_id, username="SYSTEM", action_type="load",
            object_type="well", object_id=well_id, object_name=well_name,
            description=f"Loaded DLIS (dlisio): {filename}",
        )
    except Exception as exc:
        logger.warning("DLIS load audit log failed for well %s: %s", well_id, exc)


def create_well(conn, well_meta: dict, project_id: str, user_id: str) -> str:
    """Insert a new well record and return its ID."""
    well_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO wells (well_id, project_id, well_name, uwi, operator, field, country, date_loaded, loaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)",
        (
            well_id, project_id,
            well_meta.get("WELL", "Unknown"),
            well_meta.get("UWI"),
            well_meta.get("COMP"),
            well_meta.get("FLD"),
            well_meta.get("CTRY"),
            user_id,
        ),
    )
    return well_id


def find_existing_well(conn, well_name: str, project_id: str) -> Optional[str]:
    """Return well_id if well exists, else None."""
    row = conn.execute(
        "SELECT well_id FROM wells WHERE well_name = ? AND is_active = TRUE AND project_id = ?",
        [well_name, project_id],
    ).fetchone()
    return row[0] if row else None
