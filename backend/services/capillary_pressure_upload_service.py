"""Temp-file upload helpers for capillary pressure (no vault path needed)."""
from __future__ import annotations

import base64
import os
import uuid
from typing import Any, Dict, Optional

from loaders.capillary_pressure_parser import parse_capillary_file
from services.capillary_pressure_commit_service import commit_capillary_file

TEMP_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "cp_upload_tmp")
os.makedirs(TEMP_DIR, exist_ok=True)


def _save_temp(filename: str, content_b64: str) -> str:
    tid = str(uuid.uuid4())
    ext = os.path.splitext(filename)[1].lower() or ".bin"
    path = os.path.join(TEMP_DIR, tid + ext)
    with open(path, "wb") as f:
        f.write(base64.b64decode(content_b64))
    # store original filename
    with open(path + ".name", "w") as f:
        f.write(filename)
    return tid, path


def _path_for(tid: str) -> Optional[str]:
    for fn in os.listdir(TEMP_DIR):
        if fn.startswith(tid + ".") and not fn.endswith(".name"):
            return os.path.join(TEMP_DIR, fn)
    return None


def analyze_upload(filename: str, content_b64: str, pc_col=None, sw_col=None) -> Dict[str, Any]:
    tid, path = _save_temp(filename, content_b64)
    result = parse_capillary_file(path, preview_only=True)
    if pc_col is not None or sw_col is not None:
        from loaders.capillary_pressure_parser import detect_pc_sw_cols
        for s in result.get("samples", []):
            dpi, dsi = detect_pc_sw_cols(s.get("raw_columns", []))
            pi = pc_col if pc_col is not None else dpi
            si = sw_col if sw_col is not None else dsi
            if pi is None or si is None or pi < 0 or si < 0:
                continue
            pts = []
            for r in s.get("raw_rows", []):
                try:
                    pts.append({"pc_psia": float(r[pi]), "sw_frac": float(r[si])})
                except (ValueError, TypeError, IndexError):
                    continue
            if pts:
                s["curve_points"] = pts
    return {"temp_id": tid, "filename": filename, "parser_result": result}


def _cleanup_temp(tid: str) -> None:
    for fn in os.listdir(TEMP_DIR):
        if fn.startswith(tid + "."):
            try:
                os.remove(os.path.join(TEMP_DIR, fn))
            except OSError:
                pass


def commit_upload(temp_id: str, well_id: Optional[str] = None, name: Optional[str] = None, project_id: Optional[str] = None) -> Dict[str, Any]:
    path = _path_for(temp_id)
    if not path:
        raise FileNotFoundError("temp file not found")
    fname = temp_id
    try:
        with open(path + ".name") as f:
            fname = f.read().strip() or fname
    except Exception:
        pass
    from database.connection import get_db
    conn = get_db.get_connection()
    result = commit_capillary_file(conn, path, None, well_id, name or fname, project_id)
    _cleanup_temp(temp_id)
    return result