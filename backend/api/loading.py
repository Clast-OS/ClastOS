"""
Loading pipeline: Analyze and Commit LAS files to project database using lasio.

Flow:
  1. POST /load/analyze  — parse LAS from vault with lasio, return preview (fast, no DB writes)
  2. POST /load/commit   — read LAS from vault, parse fresh with lasio, write wells/curves/data to DB

No in-memory cache. The commit always re-reads from vault for reliability.
"""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import List, Optional, Dict, Any
import uuid
import os
import sys
from pathlib import Path
import lasio
import numpy as np
from loaders.formation_tops_parser import parse_formation_tops_csv
from services.formation_tops_service import import_formation_tops as ft_import
from database.connection import get_db
from vault.vault import get_file_path
from database.connection import get_db, get_active_project
from database.project_service import cleanup_empty_curves

router = APIRouter(prefix="/load", tags=["loading"])


# ── Request Models ──────────────────────────────────────

class AnalyzeRequest(BaseModel):
    vault_file_path: str
    project_path: Optional[str] = None

class CommitRequest(BaseModel):
    project_path: Optional[str] = None
    vault_file_path: str
    filename: str
    formation_column: Optional[str] = None  # CSV column name for formation
    depth_column: Optional[str] = None  # CSV column name for depth


# ── Helpers ─────────────────────────────────────────────

def _resolve_project(request_path: Optional[str]):
    """Get a valid project_path and ensure DB is connected."""
    print(f"[RESOLVE] Starting project resolution for path: {request_path}")
    project_path = request_path
    if not project_path:
        active = get_active_project()
        project_path = active.get("project_path") if active else None
        print(f"[RESOLVE] Using active project from global state: {project_path}")

    if not project_path:
        print("[RESOLVE] ✕ No project path found.")
        raise HTTPException(status_code=400, detail="No project is open.")

    db_path = os.path.join(project_path, 'project.duckdb')
    if not os.path.exists(db_path):
        print(f"[RESOLVE] ✕ No database at {db_path}")
        raise HTTPException(status_code=400, detail=f"No database at {db_path}")

    # Ensure connection is initialized
    print(f"[RESOLVE] Checking database connection for {db_path}...")
    try:
        # get_db.get_connection() will call initialize if _connection is None
        get_db.get_connection()
        print("[RESOLVE] ✓ Connection is healthy.")
    except Exception as e:
        print(f"[RESOLVE] ✕ Connection failed: {e}")
        # Re-attempting initialize is handled by get_connection if it was just a transient None
        # but if duckdb.connect() fails with IOException, it will throw here.
        raise HTTPException(status_code=500, detail=f"Database lock error: {str(e)}")

    return project_path


def _get_las_full_path(project_path: str, vault_file_path: str) -> str:
    """Get absolute path to LAS file in vault."""
    print(f"[VAULT] Finding path for {vault_file_path} in project {project_path}")
    try:
        path = get_file_path(project_path, vault_file_path)
        print(f"[VAULT] ✓ Path resolved: {path}")
        return path
    except (ValueError, FileNotFoundError) as e:
        print(f"[VAULT] ✕ File not found: {e}")
        raise HTTPException(status_code=404, detail=f"Vault file not found: {e}")


def _detect_file_type(full_path: str) -> str:
    """Detect if file is LAS or CSV based on content."""
    try:
        with open(full_path, 'r', encoding='utf-8', errors='replace') as f:
            first_lines = []
            for _ in range(5):
                line = f.readline()
                if not line:
                    break
                first_lines.append(line.strip())
            
            # Check for LAS file (starts with ~)
            for line in first_lines:
                if line.startswith('~'):
                    return 'las'
            
            # Check for CSV (has commas and looks like tabular data)
            for line in first_lines:
                if ',' in line and len(line.split(',')) >= 2:
                    return 'csv'
            
            return 'unknown'
    except Exception as e:
        print(f"[DETECT] Error detecting file type: {e}")
        return 'unknown'


def _parse_with_lasio(full_path: str, preview_only: bool = False) -> Dict[str, Any]:
    """Use lasio to parse the file and return a structured dict for the system."""
    print(f"[LASIO] Reading file: {full_path} (preview={preview_only})")
    try:
        las = lasio.read(full_path)
        print(f"[LASIO] ✓ Read success. Curves found: {len(las.curves)}")
    except Exception as e:
        print(f"[LASIO] ✕ Error reading file: {e}")
        raise HTTPException(status_code=400, detail=f"lasio failed to read file: {str(e)}")

    # Extract well metadata
    well_meta = {}
    for item in las.well:
        well_meta[item.mnemonic] = item.value
    
    # Map common fields for frontend/DB
    mapped_meta = {
        'WELL': str(well_meta.get('WELL', 'Unknown')),
        'UWI': str(well_meta.get('UWI', '')),
        'COMP': str(well_meta.get('COMP', '')),
        'FLD': str(well_meta.get('FLD', '')),
        'CTRY': str(well_meta.get('CTRY', '')),
        'STRT': float(well_meta.get('STRT', 0)),
        'STOP': float(well_meta.get('STOP', 0)),
        'STEP': float(well_meta.get('STEP', 0)),
        'STRT_UNIT': str(well_meta.get('UNIT', 'M')),
        'NULL': float(well_meta.get('NULL', -999.25))
    }

    # Find depth curve
    depth_curve = None
    for c in las.curves:
        if c.mnemonic.upper() in ('DEPT', 'DEPTH'):
            depth_curve = c
            break
    if not depth_curve:
        depth_curve = las.curves[0] # Fallback to first curve as depth index

    # For preview, we only return a slice to the frontend
    # For full commit, we keep them as numpy arrays
    primary_depths_array = depth_curve.data
    
    curves_data = []
    total_null_count = 0

    for c in las.curves:
        # values is already a numpy array, lasio replaces NULL with NaN
        values = c.data
        valid_mask = ~np.isnan(values)
        total_null_count += int(np.sum(~valid_mask))
        
        # Stats (Fast numpy)
        if np.any(valid_mask):
            v_min = float(np.min(values[valid_mask]))
            v_max = float(np.max(values[valid_mask]))
            v_mean = float(np.mean(values[valid_mask]))
        else:
            v_min, v_max, v_mean = 0.0, 0.0, 0.0

        curve_info = {
            'mnemonic_original': str(c.mnemonic),
            'mnemonic_standard': str(c.mnemonic), # Simple implementation: use original as standard
            'unit_original': str(c.unit),
            'description': str(c.descr),
            'data': {
                'min': v_min,
                'max': v_max,
                'mean': v_mean,
            }
        }

        if preview_only:
            # Sliced preview for frontend JSON
            preview_len = min(500, len(values))
            curve_info['data']['values'] = [float(v) if not np.isnan(v) else None for v in values[:preview_len]]
            curve_info['data']['quality_flags'] = [0 if not np.isnan(v) else 3 for v in values[:preview_len]]
        else:
            # Full numpy arrays for backend commit
            curve_info['data']['values'] = values
            curve_info['data']['quality_flags'] = np.where(np.isnan(values), 3, 0).astype(np.int32)
        
        curves_data.append(curve_info)

    result = {
        'curves': curves_data,
        'well_metadata': mapped_meta,
        'null_summary': {
            'declared_null_count': int(total_null_count)
        },
        'errors': [],
    }

    if preview_only:
        preview_len = min(500, len(primary_depths_array))
        result['primary_depths'] = primary_depths_array[:preview_len].tolist()
    else:
        result['primary_depths'] = primary_depths_array

    return result


# ── POST /load/analyze ──────────────────────────────────

@router.get("/debug-lasio")
def debug_lasio():
    """Diagnostic endpoint to verify lasio environment."""
    try:
        import lasio
        import numpy as np
        return {
            "status": "ok",
            "lasio_version": lasio.__version__,
            "numpy_version": np.__version__,
            "python_executable": sys.executable,
        }
    except Exception as e:
        return {"status": "error", "message": str(e)}

@router.post("/analyze")
async def analyze_file(request: AnalyzeRequest):
    """Parse a LAS file from vault using lasio and return a preview."""
    project_path = _resolve_project(request.project_path)
    full_path = _get_las_full_path(project_path, request.vault_file_path)
    
    print(f"[ANALYZE] Parsing with lasio: {full_path}")
    result = _parse_with_lasio(full_path, preview_only=True)

    # Check for duplicate well
    well_name = result['well_metadata'].get('WELL')
    uwi = result['well_metadata'].get('UWI')
    duplicate = None

    if well_name or uwi:
        conn = get_db.get_connection()
        query = "SELECT well_id, well_name, date_loaded FROM wells WHERE "
        params = []
        if well_name and uwi:
            query += "well_name = ? OR uwi = ?"
            params = [well_name, uwi]
        elif well_name:
            query += "well_name = ?"
            params = [well_name]
        else:
            query += "uwi = ?"
            params = [uwi]

        existing = conn.execute(query, params).fetchone()
        if existing:
            duplicate = {
                "well_id": existing[0],
                "name": existing[1],
                "date_loaded": existing[2].isoformat() if existing[2] else None
            }

    return {
        "job_id": str(uuid.uuid4()),
        "parser_result": result,
        "duplicate_well": duplicate,
        "vault_file_path": request.vault_file_path
    }


# ── POST /load/commit ──────────────────────────────────

@router.post("/commit")
def commit_load(request: CommitRequest):
    """
    Read LAS from vault, parse with lasio, write everything to DB.
    Or import CSV as formation tops if applicable.
    """
    print(f"\n{'='*60}")
    print(f"[COMMIT START] — {request.filename}")
    print(f"{'='*60}")
    
    # 0. RESOLVE ENV
    try:
        project_path = _resolve_project(request.project_path)
    except Exception as e:
        print(f"[COMMIT] ✕ Project resolution failed: {e}")
        raise e

    # 0b. DETECT FILE TYPE
    full_path = Path(project_path) / request.vault_file_path
    file_type = _detect_file_type(str(full_path))
    print(f"[COMMIT] Detected file type: {file_type}")

    # Handle CSV files as formation tops
    if file_type == 'csv':
        print(f"[COMMIT] Processing as formation tops CSV...")
        try:
            with open(full_path, 'r', encoding='utf-8') as f:
                csv_content = f.read()
            
            # Get project_id from path
            project_id = str(Path(request.project_path).name)
            
            # Use a context manager to get a connection for the well query
            with get_db.locked_connection() as conn:
                wells = conn.execute("SELECT well_id, well_name FROM wells LIMIT 1").fetchone()
                if not wells:
                    raise HTTPException(status_code=400, detail="No wells found in project. Import a LAS file first.")
                
                well_id = wells[0]
                well_name = wells[1]
            
            # Build column mapping from individual parameters
            column_mapping = None
            if request.formation_column or request.depth_column:
                column_mapping = {}
                if request.formation_column:
                    column_mapping['formation_name'] = request.formation_column
                if request.depth_column:
                    column_mapping['top_depth'] = request.depth_column
            
            print(f"[COMMIT] formation_column={request.formation_column}, depth_column={request.depth_column}, column_mapping={column_mapping}")
            
            # Parse and import formation tops
            # Use well_name from the project as default when CSV lacks well_name column
            parse_result = parse_formation_tops_csv(csv_content, column_mapping, well_name)
            errors = parse_result.errors
            records = parse_result.records
            
            if not records:
                raise HTTPException(status_code=400, detail=f"No valid formation tops found in CSV. Errors: {errors}")
            
            result = ft_import(project_id, well_id, records, "SYSTEM")
            imported = result["imported"]
            errors = result.get("errors", []) + errors
            
            print(f"[COMMIT] ✓ Imported {imported} formation tops")
            
            return {
                "job_id": str(uuid.uuid4()),
                "message": f"Successfully imported {imported} formation tops for well {well_name}",
                "imported": imported,
                "errors": errors,
                "vault_file_path": request.vault_file_path,
                "file_type": "formation_tops"
            }
        except HTTPException:
            raise
        except Exception as e:
            print(f"[COMMIT] ✕ CSV import failed: {e}")
            raise HTTPException(status_code=400, detail=f"Failed to import formation tops: {str(e)}")

    full_path = _get_las_full_path(project_path, request.vault_file_path)

    # 1. Read & Parse
    print(f"[COMMIT LASIO] Parsing with lasio...")
    result = _parse_with_lasio(full_path)
    print(f"[COMMIT LASIO] Parsed {len(result['curves'])} curves")

    # 2. Write to DB
    conn = get_db.get_connection()

    project_row = conn.execute("SELECT project_id FROM projects LIMIT 1").fetchone()
    project_id = project_row[0] if project_row else str(uuid.uuid4())

    user_row = conn.execute("SELECT user_id FROM users LIMIT 1").fetchone()
    user_id = user_row[0] if user_row else "SYSTEM"

    well_meta = result['well_metadata']
    well_name = well_meta.get('WELL', 'Unknown')

    # 2a. Create or reuse Well
    print(f"[COMMIT LASIO] Checking for existing well: name='{well_name}', project_id='{project_id}'")
    existing_well = conn.execute(
        "SELECT well_id FROM wells WHERE well_name = ? AND is_active = TRUE AND project_id = ?",
        [well_name, project_id]
    ).fetchone()

    if existing_well:
        well_id = existing_well[0]
        print(f"[COMMIT LASIO] Reusing well: {well_id}")
    else:
        well_id = str(uuid.uuid4())
        conn.execute("""
            INSERT INTO wells (
                well_id, project_id, well_name, uwi, operator, field,
                country, date_loaded, loaded_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
        """, (
            well_id, project_id, well_name,
            well_meta.get('UWI'), well_meta.get('COMP'),
            well_meta.get('FLD'), well_meta.get('CTRY'), user_id
        ))
        print(f"[COMMIT LASIO] Created well: {well_id}")

    # 2b. Create Dataset
    dataset_id = str(uuid.uuid4())
    file_id = None
    file_rec = conn.execute(
        "SELECT file_id FROM vault_files WHERE file_path = ?",
        [request.vault_file_path]
    ).fetchone()
    if file_rec:
        file_id = file_rec[0]

    conn.execute("""
        INSERT INTO datasets (
            dataset_id, well_id, dataset_name, dataset_type,
            source_file_id, date_loaded, loaded_by, depth_type
        ) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?, 'MD')
    """, (dataset_id, well_id, "Raw LAS", "LAS", file_id, user_id))
    print(f"[COMMIT LASIO] Created dataset: {dataset_id}")

    # 2c. Primary Depths (Numpy array)
    primary_depths = result['primary_depths']
    
    # ── 2. LOOP THROUGH CURVES ──
    curves_written = 0
    total_rows_written = 0
    
    conn.execute("BEGIN TRANSACTION")
    try:
        for i, curve in enumerate(result["curves"]):
            mnemonic = curve["mnemonic_standard"] or curve["mnemonic_original"]
            mnemonic_orig = curve["mnemonic_original"]
            unit = curve["unit_original"]
            values = curve["data"]["values"] # Numpy array
            flags = curve["data"]["quality_flags"] # Numpy array
            
            # Statistics
            point_count = len(values)
            depth_from = result["well_metadata"].get("STRT", 0)
            depth_to = result["well_metadata"].get("STOP", 0)
            
            curve_id = str(uuid.uuid4())
            
            # 2c. Insert curve metadata
            conn.execute("""
                INSERT INTO curves (
                    curve_id, dataset_id, well_id, curve_name,
                    curve_name_original, curve_type, unit_original,
                    unit, depth_from, depth_to, point_count,
                    date_loaded, loaded_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
            """, (
                curve_id, dataset_id, well_id, mnemonic, mnemonic_orig,
                mnemonic, unit, unit, depth_from, depth_to, point_count, user_id
            ))

            # 2d. Bulk Insert curve data (Instantaneous with DuckDB + Numpy)
            # Create a simple mapping dict for DuckDB
            data_map = {
                "curve_id": np.full(len(values), curve_id, dtype=object),
                "depth": primary_depths,
                "depth_original": primary_depths,
                "value": np.where(np.isnan(values), 0.0, values).astype(float),
                "value_original": np.where(np.isnan(values), 0.0, values).astype(float),
                "unit_original": np.full(len(values), unit, dtype=object),
                "quality_flag": flags
            }
            
            # Register the dict as a virtual table
            temp_name = f"t_{uuid.uuid4().hex[:8]}"
            conn.register(temp_name, data_map)
            conn.execute(f"INSERT INTO curve_data SELECT * FROM {temp_name}")
            conn.unregister(temp_name)

            curves_written += 1
            total_rows_written += point_count
            
            print(f"[COMMIT LASIO] Bulk wrote {mnemonic}: {point_count} pts")

        # 2e. Link vault file to well
        conn.execute(
            "UPDATE vault_files SET well_id = ? WHERE file_path = ?",
            (well_id, request.vault_file_path)
        )

        conn.execute("COMMIT")
    except Exception as e:
        conn.execute("ROLLBACK")
        print(f"[COMMIT LASIO] Transaction failed: {e}")
        raise e

    # 2f. Audit log
    try:
        from database.audit import log_action
        log_action(
            conn, user_id=user_id, username="SYSTEM",
            action_type="load", object_type="well",
            object_id=well_id, object_name=well_name,
            description=f"Loaded LAS (lasio): {request.filename}"
        )
    except: pass

    cleanup_empty_curves(conn)

    print(f"[COMMIT LASIO] ✓ DONE — {curves_written} curves, {total_rows_written} points written")
    return {
        "status": "complete",
        "well_id": well_id,
        "stats": {
            "wells_created": 1 if not existing_well else 0,
            "datasets_created": 1,
            "curves_written": curves_written,
            "rows_written": total_rows_written,
        }
    }
