"""Capillary pressure service: parse + detect preview."""
from __future__ import annotations

from typing import Any, Dict, Optional
from loaders.capillary_pressure_parser import parse_capillary_file
from services.loading_service import resolve_project


def analyze_capillary_file(vault_file_path: str, project_path: Optional[str] = None,
                          pc_col: Optional[int] = None, sw_col: Optional[int] = None) -> Dict[str, Any]:
    project_path = resolve_project(project_path)
    from vault.vault import get_file_path
    full_path = get_file_path(project_path, vault_file_path)
    result = parse_capillary_file(full_path, preview_only=True)
    # apply column mapping override to curve_points
    if pc_col is not None or sw_col is not None:
        for s in result.get("samples", []):
            cols = s.get("raw_columns", [])
            pi = pc_col if pc_col is not None else None
            si = sw_col if sw_col is not None else None
            if pi is None:
                for j, c in enumerate(cols):
                    if "pressure" in c.lower() or c.lower() == "pc":
                        pi = j; break
            if si is None:
                for j, c in enumerate(cols):
                    if "sat" in c.lower() or c.lower().startswith("sw"):
                        si = j; break
            if pi is not None and si is not None:
                pts = []
                for r in s.get("raw_rows", []):
                    try:
                        pts.append({"pc": float(r[pi]), "sw": float(r[si])})
                    except (ValueError, TypeError, IndexError):
                        continue
                if pts:
                    s["curve_points"] = pts
    return {
        "vault_file_path": vault_file_path,
        "project_path": project_path,
        "parser_result": result,
    }