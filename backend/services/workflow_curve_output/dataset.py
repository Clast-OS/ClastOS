"""Dataset resolution for workflow curve output."""
from __future__ import annotations

import uuid

from services.commit_helpers import get_commit_context
from services.dataset_naming import get_unique_dataset_name


def resolve_dataset_id(conn, curve: dict, output_config: dict, user_id: str) -> str:
    # An explicit dataset pins the output to an existing dataset (the Sonic
    # Lab writes into the dataset its waveforms came from). It must exist,
    # be active, and belong to the same well as the curve being written.
    explicit = str(output_config.get("dataset_id") or "").strip()
    if explicit:
        row = conn.execute(
            "SELECT dataset_id FROM datasets WHERE dataset_id = ? AND well_id = ?"
            " AND is_active = TRUE",
            [explicit, curve["well_id"]],
        ).fetchone()
        if not row:
            raise ValueError(
                f"The output dataset is not available for this well, so the "
                f"curves cannot be saved into it. Reload the project or pick "
                f"another dataset."
            )
        return explicit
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
