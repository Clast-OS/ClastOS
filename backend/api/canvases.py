from __future__ import annotations

import json
from copy import deepcopy
from datetime import datetime
from typing import Any, Dict, List, Optional, Set
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from database.connection import get_active_project, get_db

router = APIRouter(tags=["canvases"])


class CanvasDocumentRequest(BaseModel):
    canvas_id: UUID
    name: str
    canvas_json: Dict[str, Any]


class CanvasDocumentUpdateRequest(BaseModel):
    name: str
    canvas_json: Dict[str, Any]


class CanvasDocumentResponse(BaseModel):
    canvas_id: str
    project_id: str
    name: str
    canvas_json: Dict[str, Any]
    created_at: Optional[str]
    updated_at: Optional[str]


def _get_active_project_id() -> str:
    active_project = get_active_project()
    project_id = active_project.get("project_id")
    if not project_id:
        raise HTTPException(status_code=400, detail="No project is open.")
    return project_id


def _serialize_timestamp(value: Any) -> Optional[str]:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    return str(value)


def _sanitize_canvas_json(conn, project_id: str, canvas_json: Dict[str, Any]) -> Dict[str, Any]:
    valid_curve_ids = {
        row[0]
        for row in conn.execute(
            """
            SELECT c.curve_id
            FROM curves c
            JOIN datasets d ON d.dataset_id = c.dataset_id
            JOIN wells w ON w.well_id = d.well_id
            WHERE w.project_id = ?
            AND w.is_active = TRUE
            AND d.is_active = TRUE
            AND c.is_active = TRUE
            """,
            [project_id],
        ).fetchall()
    }
    valid_well_ids = {
        row[0]
        for row in conn.execute(
            """
            SELECT well_id
            FROM wells
            WHERE project_id = ?
            AND is_active = TRUE
            """,
            [project_id],
        ).fetchall()
    }

    sanitized = deepcopy(canvas_json)
    panels = sanitized.get("panels", [])
    if not isinstance(panels, list):
        sanitized["panels"] = []
        return sanitized

    sanitized_panels: List[Dict[str, Any]] = []
    for panel in panels:
        tracks = panel.get("tracks", []) if isinstance(panel, dict) else []
        if not isinstance(tracks, list):
            tracks = []

        sanitized_tracks: List[Dict[str, Any]] = []
        for track in tracks:
            curves = track.get("curves", []) if isinstance(track, dict) else []
            if not isinstance(curves, list):
                curves = []

            sanitized_curves = [
                curve
                for curve in curves
                if isinstance(curve, dict)
                and curve.get("curveId") in valid_curve_ids
                and curve.get("wellId") in valid_well_ids
            ]

            if sanitized_curves:
                sanitized_track = dict(track)
                sanitized_track["curves"] = sanitized_curves
                sanitized_tracks.append(sanitized_track)

        sanitized_panel = dict(panel) if isinstance(panel, dict) else {}
        sanitized_panel["tracks"] = sanitized_tracks
        sanitized_panels.append(sanitized_panel)

    sanitized["panels"] = sanitized_panels
    return sanitized


@router.get("/canvases", response_model=List[CanvasDocumentResponse])
def get_canvases() -> List[CanvasDocumentResponse]:
    try:
        with get_db.locked_connection() as conn:
            project_id = _get_active_project_id()
            rows = conn.execute(
                """
                SELECT canvas_id, project_id, name, canvas_json, created_at, updated_at
                FROM canvas_documents
                WHERE project_id = ?
                AND is_active = TRUE
                ORDER BY updated_at DESC, created_at DESC
                """,
                [project_id],
            ).fetchall()

            responses: List[CanvasDocumentResponse] = []
            for row in rows:
                canvas_json = _sanitize_canvas_json(conn, project_id, json.loads(row[3]))
                if canvas_json != json.loads(row[3]):
                    conn.execute(
                        """
                        UPDATE canvas_documents
                        SET canvas_json = ?, updated_at = ?
                        WHERE canvas_id = ?
                        AND project_id = ?
                        """,
                        [json.dumps(canvas_json), datetime.utcnow(), row[0], project_id],
                    )

                responses.append(
                    CanvasDocumentResponse(
                        canvas_id=row[0],
                        project_id=row[1],
                        name=row[2],
                        canvas_json=canvas_json,
                        created_at=_serialize_timestamp(row[4]),
                        updated_at=_serialize_timestamp(row[5]),
                    )
                )

            return responses
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.post("/canvases", response_model=CanvasDocumentResponse)
def create_canvas(request: CanvasDocumentRequest) -> CanvasDocumentResponse:
    try:
        with get_db.locked_connection() as conn:
            project_id = _get_active_project_id()
            timestamp = datetime.utcnow()
            canvas_id = str(request.canvas_id)
            sanitized_canvas_json = _sanitize_canvas_json(conn, project_id, request.canvas_json)
            canvas_json = json.dumps(sanitized_canvas_json)

            conn.execute(
                """
                INSERT INTO canvas_documents (
                    canvas_id, project_id, name, canvas_json, created_at, updated_at, is_active
                )
                VALUES (?, ?, ?, ?, ?, ?, TRUE)
                """,
                [canvas_id, project_id, request.name, canvas_json, timestamp, timestamp],
            )

            return CanvasDocumentResponse(
                canvas_id=canvas_id,
                project_id=project_id,
                name=request.name,
                canvas_json=sanitized_canvas_json,
                created_at=timestamp.isoformat(),
                updated_at=timestamp.isoformat(),
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.put("/canvases/{canvas_id}", response_model=CanvasDocumentResponse)
def update_canvas(canvas_id: UUID, request: CanvasDocumentUpdateRequest) -> CanvasDocumentResponse:
    try:
        with get_db.locked_connection() as conn:
            project_id = _get_active_project_id()
            timestamp = datetime.utcnow()
            canvas_id_str = str(canvas_id)
            sanitized_canvas_json = _sanitize_canvas_json(conn, project_id, request.canvas_json)
            canvas_json = json.dumps(sanitized_canvas_json)

            updated = conn.execute(
                """
                UPDATE canvas_documents
                SET name = ?, canvas_json = ?, updated_at = ?
                WHERE canvas_id = ?
                AND project_id = ?
                AND is_active = TRUE
                RETURNING created_at
                """,
                [request.name, canvas_json, timestamp, canvas_id_str, project_id],
            ).fetchone()

            if updated is None:
                raise HTTPException(status_code=404, detail="Canvas not found.")

            return CanvasDocumentResponse(
                canvas_id=canvas_id_str,
                project_id=project_id,
                name=request.name,
                canvas_json=sanitized_canvas_json,
                created_at=_serialize_timestamp(updated[0]),
                updated_at=timestamp.isoformat(),
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.delete("/canvases/{canvas_id}")
def delete_canvas(canvas_id: UUID) -> Dict[str, str]:
    try:
        with get_db.locked_connection() as conn:
            project_id = _get_active_project_id()
            canvas_id_str = str(canvas_id)

            deleted = conn.execute(
                """
                UPDATE canvas_documents
                SET is_active = FALSE, updated_at = ?
                WHERE canvas_id = ?
                AND project_id = ?
                AND is_active = TRUE
                RETURNING canvas_id
                """,
                [datetime.utcnow(), canvas_id_str, project_id],
            ).fetchone()

            if deleted is None:
                raise HTTPException(status_code=404, detail="Canvas not found.")

            return {"status": "success", "canvas_id": canvas_id_str}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
