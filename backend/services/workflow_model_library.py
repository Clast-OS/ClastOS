from __future__ import annotations

import json
from typing import Any

from database.connection import get_db
from database.connection_project import get_active_project
from database.project_service import get_current_user, get_project_id_and_name
from services.service_errors import ActiveProjectRequiredError


def _project_id() -> str:
    project_id = get_active_project().get("project_id")
    if project_id:
        return str(project_id)
    with get_db.locked_connection() as conn:
        project = get_project_id_and_name(conn)
    if project and project[0]:
        return str(project[0])
    raise ActiveProjectRequiredError("No project is open.")


def _user_id(conn: Any) -> str:
    current_user = get_current_user(conn)
    return str(current_user[0]) if current_user else "system"


def list_saved_regressor_models() -> list[dict[str, Any]]:
    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT model_id, name, algorithm, target, summary_json, created_at, updated_at "
            "FROM workflow_regressor_models WHERE project_id = ? ORDER BY updated_at DESC, name",
            [_project_id()],
        ).fetchall()
    return [_summary(row) for row in rows]


def get_saved_regressor_model(model_id: str) -> dict[str, Any]:
    with get_db.locked_connection() as conn:
        row = conn.execute(
            "SELECT model_id, project_id, name, algorithm, target, model_json, summary_json, created_at, updated_at "
            "FROM workflow_regressor_models WHERE model_id = ? AND project_id = ?",
            [model_id, _project_id()],
        ).fetchone()
    if row is None:
        raise FileNotFoundError("Saved model not found.")
    summary = _summary((row[0], row[2], row[3], row[4], row[6], row[7], row[8]))
    return {**summary, "project_id": row[1], "model_json": json.loads(row[5])}


def save_regressor_model(
    model_id: str, name: str, model_json: dict[str, Any], summary_json: dict[str, Any] | None
) -> dict[str, Any]:
    project_id = _project_id()
    algorithm = str(model_json.get("algorithm") or "unknown")
    target = str(model_json.get("target") or "unknown")
    with get_db.locked_connection() as conn:
        existing = conn.execute(
            "SELECT 1 FROM workflow_regressor_models WHERE model_id = ? AND project_id = ?",
            [model_id, project_id],
        ).fetchone()
        payload = json.dumps(model_json)
        summary = json.dumps(summary_json) if summary_json is not None else None
        if existing is None:
            conn.execute(
                "INSERT INTO workflow_regressor_models "
                "(model_id, project_id, name, algorithm, target, model_json, summary_json, created_by, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)",
                [model_id, project_id, name, algorithm, target, payload, summary, _user_id(conn)],
            )
        else:
            conn.execute(
                "UPDATE workflow_regressor_models SET name = ?, algorithm = ?, target = ?, "
                "model_json = ?, summary_json = ?, updated_at = CURRENT_TIMESTAMP "
                "WHERE model_id = ? AND project_id = ?",
                [name, algorithm, target, payload, summary, model_id, project_id],
            )
        created = conn.execute(
            "SELECT created_at, updated_at FROM workflow_regressor_models WHERE model_id = ? AND project_id = ?",
            [model_id, project_id],
        ).fetchone()
    return {
        "model_id": model_id,
        "project_id": project_id,
        "name": name,
        "algorithm": algorithm,
        "target": target,
        "summary_json": summary_json,
        "created_at": str(created[0]) if created else None,
        "updated_at": str(created[1]) if created else None,
    }


def delete_saved_regressor_model(model_id: str) -> None:
    with get_db.locked_connection() as conn:
        existing = conn.execute(
            "SELECT 1 FROM workflow_regressor_models WHERE model_id = ? AND project_id = ?",
            [model_id, _project_id()],
        ).fetchone()
        if existing:
            conn.execute(
                "DELETE FROM workflow_regressor_models WHERE model_id = ? AND project_id = ?",
                [model_id, _project_id()],
            )
    if existing is None:
        raise FileNotFoundError("Saved model not found.")


def _summary(row: tuple) -> dict[str, Any]:
    return {
        "model_id": row[0],
        "name": row[1],
        "algorithm": row[2],
        "target": row[3],
        "summary_json": json.loads(row[4]) if row[4] else None,
        "created_at": str(row[5]) if row[5] else None,
        "updated_at": str(row[6]) if row[6] else None,
    }
