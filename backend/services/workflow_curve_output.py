from __future__ import annotations

import uuid
import numpy as np

from services.commit_helpers import bulk_insert_curve_data, get_commit_context
from services.curve_family import resolve_family, valid_count
from services.dataset_naming import get_unique_dataset_name


def save_curve_output(conn, curve: dict, config: dict, output_config: dict) -> dict:
    if not config.get("writeEnabled", True):
        return {"curve": curve}
    project_id, user_id = get_commit_context(conn)
    dataset_id = _dataset_id(conn, curve, output_config, user_id)
    curve_name = _curve_name(conn, dataset_id, config, output_config)
    parent_curve_id, version_number = _curve_lineage(conn, dataset_id, curve_name, output_config)
    curve_id = str(uuid.uuid4())
    values = np.asarray(curve["value"], dtype=float)
    flags = np.where(np.isfinite(values), 0, 3).astype(int)
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit_original, unit, depth_from, depth_to, point_count, min_value, max_value, "
        "mean_value, version_number, loaded_by, parent_curve_id, processing_note, "
        "family, valid_count, total_count) "
        "VALUES (?, ?, ?, ?, ?, 'workflow', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            curve_id, dataset_id, curve["well_id"], curve_name, curve_name, curve["unit"], curve["unit"],
            float(curve["depth"][0]), float(curve["depth"][-1]), int(np.isfinite(values).sum()),
            float(np.nanmin(values)), float(np.nanmax(values)), float(np.nanmean(values)), version_number,
            user_id, parent_curve_id or curve.get("source_curve_id"), f"Workflow output for {project_id}",
            resolve_family(conn, curve_name), int(np.isfinite(values).sum()), int(values.size),
        ],
    )
    bulk_insert_curve_data(conn, curve_id, np.asarray(curve["depth"], dtype=float), values, flags, curve["unit"])
    return {"curve_out": {**curve, "curve_id": curve_id, "curve_name": curve_name}}


def _dataset_id(conn, curve: dict, output_config: dict, user_id: str) -> str:
    target = output_config.get("target")
    if target == "parent" and curve.get("dataset_id"):
        return curve["dataset_id"]
    name = output_config.get("dataset_name") or "Workflow Outputs"
    row = conn.execute(
        "SELECT dataset_id FROM datasets WHERE well_id = ? AND dataset_name = ? AND is_active = TRUE",
        [curve["well_id"], name],
    ).fetchone()
    if target == "existing":
        if row:
            return row[0]
        raise ValueError(f"Dataset {name!r} was not found for well {curve['well_id']!r}.")
    if target != "new" and row:
        return row[0]
    dataset_id = str(uuid.uuid4())
    dataset_name = get_unique_dataset_name(conn, curve["well_id"], name) if target == "new" else name
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) "
        "VALUES (?, ?, ?, 'workflow', ?, ?, 'MD', ?)",
        [dataset_id, curve["well_id"], dataset_name, curve["depth"][0], curve["depth"][-1], user_id],
    )
    return dataset_id


def _curve_name(conn, dataset_id: str, config: dict, output_config: dict) -> str:
    base_name = f'{config.get("curveName") or "Vsh_GR"}{output_config.get("suffix") or ""}'
    if not _active_curve(conn, dataset_id, base_name) or output_config.get("on_conflict") == "overwrite":
        return base_name
    index = 2
    while True:
        candidate = f"{base_name}_{index}"
        if not _active_curve(conn, dataset_id, candidate):
            return candidate
        index += 1


def _curve_lineage(conn, dataset_id: str, curve_name: str, output_config: dict) -> tuple[str | None, int]:
    row = _active_curve(conn, dataset_id, curve_name)
    if not row:
        return None, 1
    if output_config.get("on_conflict") == "overwrite":
        conn.execute("UPDATE curves SET is_active = FALSE WHERE curve_id = ?", [row[0]])
    return row[0], int(row[1] or 1) + 1


def _active_curve(conn, dataset_id: str, curve_name: str):
    return conn.execute(
        "SELECT curve_id, version_number FROM curves WHERE dataset_id = ? AND UPPER(curve_name) = UPPER(?) "
        "AND is_active = TRUE ORDER BY version_number DESC, date_loaded DESC LIMIT 1",
        [dataset_id, curve_name],
    ).fetchone()
