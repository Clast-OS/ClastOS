"""Canvas service — CRUD operations for canvas documents."""
from __future__ import annotations

import json
from datetime import datetime
from typing import Any, Dict, List, Optional

from database.connection import get_db
from database.connection_project import get_active_project
from services.canvas_sanitizer import sanitize_canvas_json


def get_active_project_id() -> str:
    """Return active project_id or raise."""
    active_project = get_active_project()
    project_id = active_project.get("project_id")
    if not project_id:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="No project is open.")
    return project_id


def serialize_timestamp(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def get_canvases_for_project() -> List[Dict[str, Any]]:
    """Get all canvases for active project, sanitized."""
    project_id = get_active_project_id()
    with get_db.locked_connection() as conn:
        rows = conn.execute(
            "SELECT canvas_id, project_id, name, canvas_json, created_at, updated_at FROM canvas_documents WHERE project_id = ? AND is_active = TRUE ORDER BY updated_at DESC, created_at DESC", [project_id],
        ).fetchall()
        responses = []
        for row in rows:
            raw_json = json.loads(row[3])
            canvas_json = sanitize_canvas_json(conn, project_id, raw_json)
            if canvas_json != raw_json:
                conn.execute("UPDATE canvas_documents SET canvas_json = ?, updated_at = ? WHERE canvas_id = ? AND project_id = ?", [json.dumps(canvas_json), datetime.utcnow(), row[0], project_id])
            responses.append({"canvas_id": row[0], "project_id": row[1], "name": row[2], "canvas_json": canvas_json, "created_at": serialize_timestamp(row[4]), "updated_at": serialize_timestamp(row[5])})
        return responses


def get_canvas_by_id(canvas_id: str) -> Dict[str, Any]:
    """Get a single canvas document by ID, sanitized."""
    project_id = get_active_project_id()
    with get_db.locked_connection() as conn:
        row = conn.execute(
            "SELECT canvas_id, project_id, name, canvas_json, created_at, updated_at FROM canvas_documents WHERE canvas_id = ? AND project_id = ? AND is_active = TRUE", [canvas_id, project_id],
        ).fetchone()
        if row is None:
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Canvas not found.")
        raw_json = json.loads(row[3])
        canvas_json = sanitize_canvas_json(conn, project_id, raw_json)
        if canvas_json != raw_json:
            conn.execute("UPDATE canvas_documents SET canvas_json = ?, updated_at = ? WHERE canvas_id = ? AND project_id = ?", [json.dumps(canvas_json), datetime.utcnow(), row[0], project_id])
        return {"canvas_id": row[0], "project_id": row[1], "name": row[2], "canvas_json": canvas_json, "created_at": serialize_timestamp(row[4]), "updated_at": serialize_timestamp(row[5])}


def create_canvas_record(canvas_id: str, name: str, canvas_json: Dict[str, Any]) -> Dict[str, Any]:
    """Create a new canvas document."""
    project_id = get_active_project_id()
    with get_db.locked_connection() as conn:
        timestamp = datetime.utcnow()
        sanitized = sanitize_canvas_json(conn, project_id, canvas_json)
        conn.execute("INSERT INTO canvas_documents (canvas_id, project_id, name, canvas_json, created_at, updated_at, is_active) VALUES (?, ?, ?, ?, ?, ?, TRUE)", [canvas_id, project_id, name, json.dumps(sanitized), timestamp, timestamp])
        return {"canvas_id": canvas_id, "project_id": project_id, "name": name, "canvas_json": sanitized, "created_at": timestamp.isoformat(), "updated_at": timestamp.isoformat()}


def update_canvas_record(canvas_id: str, name: str, canvas_json: Dict[str, Any]) -> Dict[str, Any]:
    """Update an existing canvas document."""
    project_id = get_active_project_id()
    with get_db.locked_connection() as conn:
        timestamp = datetime.utcnow()
        sanitized = sanitize_canvas_json(conn, project_id, canvas_json)
        updated = conn.execute("UPDATE canvas_documents SET name = ?, canvas_json = ?, updated_at = ? WHERE canvas_id = ? AND project_id = ? AND is_active = TRUE RETURNING created_at", [name, json.dumps(sanitized), timestamp, canvas_id, project_id]).fetchone()
        if updated is None:
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Canvas not found.")
        return {"canvas_id": canvas_id, "project_id": project_id, "name": name, "canvas_json": sanitized, "created_at": serialize_timestamp(updated[0]), "updated_at": timestamp.isoformat()}


def delete_canvas_record(canvas_id: str) -> str:
    """Soft-delete a canvas document. Returns canvas_id on success."""
    project_id = get_active_project_id()
    with get_db.locked_connection() as conn:
        deleted = conn.execute("UPDATE canvas_documents SET is_active = FALSE, updated_at = ? WHERE canvas_id = ? AND project_id = ? AND is_active = TRUE RETURNING canvas_id", [datetime.utcnow(), canvas_id, project_id]).fetchone()
        if deleted is None:
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Canvas not found.")
        return canvas_id
