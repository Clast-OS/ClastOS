from __future__ import annotations

from typing import Any

from database.connection import get_db
from services.workflow_curve_output import save_curve_output

from .run import run_user_node
from .run_models import UserNodePersistInput, UserNodeRunInput, UserNodeRunResult


def run_user_node_and_persist(node_id: str, request: UserNodePersistInput, conn=None) -> UserNodeRunResult:
    run_request = UserNodeRunInput(
        **request.model_dump(exclude={"output_config", "curve_name", "write_enabled"})
    )
    result = run_user_node(node_id, run_request)
    if result.status != "done" or not result.outputs:
        return result
    if not request.write_enabled:
        return result
    errors = _curve_persistence_errors(result.outputs.get("curves"))
    if errors:
        return result.model_copy(update={"status": "invalid_output", "validation_errors": errors})
    persisted = _persist_curves(
        result.outputs.get("curves"), request.output_config.model_dump(), request.curve_name, conn
    )
    return result.model_copy(update={"persisted_outputs": persisted})


def _persist_curves(value: Any, output_config: dict[str, Any], curve_name: str | None, conn=None) -> list[dict[str, Any]]:
    if not isinstance(value, list) or not value:
        return []
    if conn is not None:
        return [_persist_curve(conn, item, output_config, curve_name) for item in value if isinstance(item, dict)]
    with get_db.locked_connection() as conn:
        return [_persist_curve(conn, item, output_config, curve_name) for item in value if isinstance(item, dict)]


def _curve_persistence_errors(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    errors: list[str] = []
    for idx, item in enumerate(value):
        if not isinstance(item, dict):
            continue
        for key in ("well_id", "dataset_id", "depth"):
            if key not in item:
                errors.append(f"`curves[{idx}]` missing `{key}` for persistence.")
    return errors


def _persist_curve(conn, item: dict[str, Any], output_config: dict[str, Any], curve_name: str | None) -> dict[str, Any]:
    curve = {
        "well_id": item["well_id"],
        "dataset_id": item["dataset_id"],
        "source_curve_id": item.get("source_curve_id"),
        "depth": item["depth"],
        "value": item["values"],
        "unit": item["unit"],
    }
    config = {"curveName": curve_name or item["name"], "writeEnabled": True}
    saved = save_curve_output(conn, curve, config, output_config)["curve_out"]
    replaced_curve_id = None
    if output_config.get("on_conflict") == "overwrite":
        replaced_curve_id = conn.execute(
            "SELECT parent_curve_id FROM curves WHERE curve_id = ?",
            [saved["curve_id"]],
        ).fetchone()
    return {
        "type": "Curve",
        "curve_id": saved["curve_id"],
        "curve_name": saved["curve_name"],
        "well_id": saved["well_id"],
        "dataset_id": saved["dataset_id"],
        "replaced_curve_id": replaced_curve_id[0] if replaced_curve_id else None,
    }
