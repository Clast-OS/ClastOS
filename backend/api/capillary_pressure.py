"""Capillary pressure loading routes."""
import json
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional

from services.capillary_pressure_service import analyze_capillary_file
from services.capillary_pressure_commit_service import commit_capillary_file, delete_capillary_dataset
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


@router.get("/wells/{well_id}/summary")
def well_summary(well_id: str):
    """Lightweight dataset summary (no points) for the project browser node."""
    try:
        conn = get_db.get_connection()
        rows = conn.execute(
            "SELECT d.dataset_id, d.name, d.measurement_type, COUNT(s.sample_id) "
            "FROM cp_datasets d LEFT JOIN cp_samples s ON s.dataset_id = d.dataset_id "
            "WHERE d.well_id = ? GROUP BY d.dataset_id, d.name, d.measurement_type "
            "ORDER BY MIN(d.created_at)",
            [well_id],
        ).fetchall()
        return {
            "well_id": well_id,
            "datasets": [
                {"dataset_id": r[0], "name": r[1], "measurement_type": r[2], "sample_count": int(r[3])}
                for r in rows
            ],
        }
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/wells/{well_id}/datasets")
def well_datasets(well_id: str):
    """All committed capillary pressure datasets (with samples and points) for a well."""
    try:
        conn = get_db.get_connection()
        ds_rows = conn.execute(
            "SELECT dataset_id, name, measurement_type, created_at, source_file, derived_dataset_id "
            "FROM cp_datasets WHERE well_id = ? ORDER BY created_at",
            [well_id],
        ).fetchall()
        datasets = []
        for did, dname, mtype, created, src, derived in ds_rows:
            srows = conn.execute(
                "SELECT sample_id, sample_name, depth_m, porosity, permeability_md, metadata_json "
                "FROM cp_samples WHERE dataset_id = ? ORDER BY depth_m NULLS LAST, sample_name",
                [did],
            ).fetchall()
            samples = []
            for sid, sname, depth, poro, perm, mjson in srows:
                prows = conn.execute(
                    "SELECT point_index, pc_psia, sw_frac, raw_json FROM cp_points WHERE sample_id = ? ORDER BY point_index",
                    [sid],
                ).fetchall()
                points = []
                for idx, pc, sw, raw in prows:
                    try:
                        raw_row = json.loads(raw) if raw else None
                    except Exception:
                        raw_row = None
                    points.append({"index": idx, "pc": pc, "sw": sw, "raw": raw_row})
                try:
                    meta = json.loads(mjson) if mjson else {}
                except Exception:
                    meta = {}
                samples.append({
                    "sample_id": sid,
                    "sample_name": sname,
                    "depth_m": depth,
                    "porosity": poro,
                    "permeability_md": perm,
                    "metadata": meta,
                    "points": points,
                })
            datasets.append({
                "dataset_id": did,
                "name": dname,
                "measurement_type": mtype,
                "created_at": str(created) if created else None,
                "source_file": src,
                "derived_dataset_id": derived,
                "samples": samples,
            })
        return {"well_id": well_id, "datasets": datasets}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/datasets/{dataset_id}")
def delete_dataset(dataset_id: str):
    """Delete a committed capillary pressure dataset and its derived curves."""
    try:
        conn = get_db.get_connection()
        return delete_capillary_dataset(conn, dataset_id)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/health")
def health():
    return {"status": "ok"}