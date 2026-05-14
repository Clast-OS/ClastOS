from __future__ import annotations

import json
from typing import Any

from fastapi import HTTPException

from database.connection import get_db
from database.connection_project import get_active_project
from database.project_service import get_current_user, get_project_id_and_name


def _project_id() -> str:
    project_id = get_active_project().get("project_id")
    if project_id:
        return str(project_id)
    with get_db.locked_connection() as conn:
        project = get_project_id_and_name(conn)
    if project and project[0]:
        return str(project[0])
    raise HTTPException(status_code=400, detail="No project is open.")


def _user_id(conn: Any) -> str:
    current_user = get_current_user(conn)
    return str(current_user[0]) if current_user else "system"


def list_saved_workflows() -> list[dict[str, Any]]:
    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT workflow_id, name, status, created_at FROM workflow_instances "
            "WHERE project_id = ? AND template_only = FALSE ORDER BY created_at DESC, name",
            [_project_id()],
        ).fetchall()
    return [
        {"workflow_id": row[0], "name": row[1], "status": row[2], "created_at": str(row[3]) if row[3] else None}
        for row in rows
    ]


def get_saved_workflow(workflow_id: str) -> dict[str, Any]:
    with get_db.locked_connection() as conn:
        row = conn.execute(
            "SELECT workflow_id, project_id, name, workflow_json, scope, status, created_at "
            "FROM workflow_instances WHERE workflow_id = ? AND project_id = ?",
            [workflow_id, _project_id()],
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Workflow not found.")
    return {
        "workflow_id": row[0],
        "project_id": row[1],
        "name": row[2],
        "workflow_json": json.loads(row[3]),
        "scope": row[4],
        "status": row[5],
        "created_at": str(row[6]) if row[6] else None,
    }


def save_workflow(workflow_id: str, name: str, workflow_json: dict[str, Any]) -> dict[str, Any]:
    project_id = _project_id()
    with get_db.locked_connection() as conn:
        created = conn.execute(
            "SELECT created_at FROM workflow_instances WHERE workflow_id = ? AND project_id = ?",
            [workflow_id, project_id],
        ).fetchone()
        payload = json.dumps(workflow_json)
        if created is None:
            conn.execute(
                "INSERT INTO workflow_instances "
                "(workflow_id, project_id, name, workflow_json, scope, template_only, created_by, created_at, status) "
                "VALUES (?, ?, ?, ?, ?, FALSE, ?, CURRENT_TIMESTAMP, ?)",
                [workflow_id, project_id, name, payload, "project", _user_id(conn), "saved"],
            )
            created_at = conn.execute(
                "SELECT created_at FROM workflow_instances WHERE workflow_id = ? AND project_id = ?",
                [workflow_id, project_id],
            ).fetchone()
        else:
            conn.execute(
                "UPDATE workflow_instances SET name = ?, workflow_json = ?, scope = ?, status = ? "
                "WHERE workflow_id = ? AND project_id = ?",
                [name, payload, "project", "saved", workflow_id, project_id],
            )
            created_at = created
    return {
        "workflow_id": workflow_id,
        "project_id": project_id,
        "name": name,
        "workflow_json": workflow_json,
        "scope": "project",
        "status": "saved",
        "created_at": str(created_at[0]) if created_at else None,
    }


def delete_saved_workflow(workflow_id: str) -> None:
    with get_db.locked_connection() as conn:
        existing = conn.execute(
            "SELECT 1 FROM workflow_instances WHERE workflow_id = ? AND project_id = ?",
            [workflow_id, _project_id()],
        ).fetchone()
        if existing:
            conn.execute(
                "DELETE FROM workflow_instances WHERE workflow_id = ? AND project_id = ?",
                [workflow_id, _project_id()],
            )
    if existing is None:
        raise HTTPException(status_code=404, detail="Workflow not found.")
