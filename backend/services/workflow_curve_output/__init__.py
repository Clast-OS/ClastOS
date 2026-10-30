"""Workflow curve output persistence."""
from __future__ import annotations

import uuid

import numpy as np

from services.commit_helpers import bulk_insert_curve_data, get_commit_context

from .dataset import resolve_dataset_id
from .lineage import resolve_curve_name, resolve_curve_lineage


def save_curve_output(conn, curve: dict, config: dict, output_config: dict) -> dict:
    if not config.get("writeEnabled", True):
        return {"curve": curve}
    project_id, user_id = get_commit_context(conn)
    dataset_id = resolve_dataset_id(conn, curve, output_config, user_id)
    curve_name = resolve_curve_name(conn, curve["well_id"], dataset_id, config, output_config)
    parent_curve_id, version_number, replaced = resolve_curve_lineage(conn, curve["well_id"], curve_name, output_config)
    curve_id = str(uuid.uuid4())
    values = np.asarray(curve["value"], dtype=float)
    flags = np.where(np.isfinite(values), 0, 3).astype(int)
    # Callers may override the default provenance; keep the historic defaults
    # so existing workflow outputs are byte-identical.
    curve_type = str(output_config.get("curve_type") or "workflow")
    processing_note = str(output_config.get("processing_note") or f"Workflow output for {project_id}")
    # Named group inside the dataset (e.g. SONIC_LAB); None keeps the curve
    # directly under its dataset in the browser tree.
    curve_group = str(output_config.get("curve_group") or "").strip() or None
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit_original, unit, measurement, depth_from, depth_to, point_count, min_value, max_value, "
        "mean_value, version_number, loaded_by, parent_curve_id, processing_note, curve_group) "
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [
            curve_id, dataset_id, curve["well_id"], curve_name, curve_name, curve_type, curve["unit"], curve["unit"],
            str(curve.get("measurement") or "") or None,
            float(curve["depth"][0]), float(curve["depth"][-1]), int(np.isfinite(values).sum()),
            float(np.nanmin(values)), float(np.nanmax(values)), float(np.nanmean(values)), version_number,
            user_id, parent_curve_id or curve.get("source_curve_id"), processing_note, curve_group,
        ],
    )
    bulk_insert_curve_data(conn, curve_id, np.asarray(curve["depth"], dtype=float), values, flags, curve["unit"])
    replaced_id = parent_curve_id if output_config.get("on_conflict") == "overwrite" else None
    return {"curve_out": {**curve, "curve_id": curve_id, "curve_name": curve_name, "replaced_curve_id": replaced_id, "replaced_curve_ids": replaced if replaced_id else []}}
