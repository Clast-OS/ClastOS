"""Capillary pressure loading routes."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

from services.capillary_pressure_service import analyze_capillary_file
from services.capillary_pressure_commit_service import commit_capillary_file
from services.capillary_pressure_upload_service import analyze_upload, commit_upload
from database.connection import get_db
from services.service_errors import ActiveProjectRequiredError

router = APIRouter(prefix="/capillary", tags=["capillary"])


class AnalyzeRequest(BaseModel):
    vault_file_path: str
    project_path: Optional[str] = None
    pc_col: Optional[int] = None
    sw_col: Optional[int] = None


class CommitRequest(BaseModel):
    vault_file_path: str
    project_path: Optional[str] = None
    well_id: Optional[str] = None
    name: Optional[str] = None


class UploadAnalyzeRequest(BaseModel):
    filename: str
    content_b64: str
    pc_col: Optional[int] = None
    sw_col: Optional[int] = None


class UploadCommitRequest(BaseModel):
    temp_id: str
    well_id: Optional[str] = None
    name: Optional[str] = None
    project_id: Optional[str] = None


@router.post("/analyze")
def analyze_file(request: AnalyzeRequest):
    try:
        return analyze_capillary_file(request.vault_file_path, request.project_path, request.pc_col, request.sw_col)
    except ActiveProjectRequiredError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/commit")
def commit_file(request: CommitRequest):
    try:
        conn = get_db.get_connection()
        return commit_capillary_file(
            conn,
            request.vault_file_path,
            request.project_path,
            request.well_id,
            request.name,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/analyze-upload")
def analyze_upload_endpoint(request: UploadAnalyzeRequest):
    try:
        return analyze_upload(request.filename, request.content_b64, request.pc_col, request.sw_col)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/commit-upload")
def commit_upload_endpoint(request: UploadCommitRequest):
    try:
        return commit_upload(request.temp_id, request.well_id, request.name, request.project_id)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/health")
def health():
    return {"status": "ok"}