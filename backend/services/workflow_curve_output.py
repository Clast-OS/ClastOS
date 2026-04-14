from __future__ import annotations

import uuid
import numpy as np

from services.commit_helpers import bulk_insert_curve_data, get_commit_context


def save_curve_output(conn, curve: dict, config: dict, output_config: dict) -> dict:
    if not config.get("writeEnabled", True):
        return {"curve": curve}
    project_id, user_id = get_commit_context(conn)
    dataset_id = _dataset_id(conn, curve, output_config, user_id)
    curve_id = str(uuid.uuid4())
    curve_name = _curve_name(config, output_config)
    values = np.asarray(curve["value"], dtype=float)
    flags = np.where(np.isfinite(values), 0, 3).astype(int)
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, "
        "mean_value, loaded_by, parent_curve_id, processing_note) "
        "VALUES (?, ?, ?, ?, ?, 'workflow', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            curve_id, dataset_id, curve["well_id"], curve_name, curve_name, curve["unit"], curve["unit"],
            float(curve["depth"][0]), float(curve["depth"][-1]), int(np.isfinite(values).sum()),
            float(np.nanmin(values)), float(np.nanmax(values)), float(np.nanmean(values)),
            user_id, curve.get("source_curve_id"), f"Workflow output for {project_id}",
        ],
    )
    bulk_insert_curve_data(conn, curve_id, np.asarray(curve["depth"], dtype=float), values, flags, curve["unit"])
    return {"curve_out": {**curve, "curve_id": curve_id, "curve_name": curve_name}}


def _dataset_id(conn, curve: dict, output_config: dict, user_id: str) -> str:
    if output_config.get("target") == "parent" and curve.get("dataset_id"):
        return curve["dataset_id"]
    name = output_config.get("dataset_name") or "Workflow Outputs"
    row = conn.execute(
        "SELECT dataset_id FROM datasets WHERE well_id = ? AND dataset_name = ? AND is_active = TRUE",
        [curve["well_id"], name],
    ).fetchone()
    if row:
        return row[0]
    dataset_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) "
        "VALUES (?, ?, ?, 'workflow', ?, ?, 'MD', ?)",
        [dataset_id, curve["well_id"], name, curve["depth"][0], curve["depth"][-1], user_id],
    )
    return dataset_id


def _curve_name(config: dict, output_config: dict) -> str:
    suffix = output_config.get("suffix") or ""
    return f'{config.get("curveName") or "VSH"}{suffix}'
