from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from database.project_service import initialize_project_folder, update_project_settings
from database.pwls_sync import sync_pwls_in_background
from typing import Dict, Any

router = APIRouter(prefix="/projects", tags=["projects"])

class ProjectCreateRequest(BaseModel):
    name: str
    location: str
    coordinate_system: str
    unit_system: str
    user_id: str

class ProjectSettingsUpdateRequest(BaseModel):
    project_id: str
    user_id: str
    coordinate_system: str

@router.post("/create")
async def create_project(req: ProjectCreateRequest) -> Dict[str, Any]:
    try:
        project_id = initialize_project_folder(
            req.location, req.name, req.coordinate_system, req.unit_system, req.user_id
        )
        return {"project_id": project_id, "status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.patch("/settings")
async def update_settings(req: ProjectSettingsUpdateRequest) -> Dict[str, Any]:
    try:
        success = update_project_settings(req.project_id, req.user_id, req.coordinate_system)
        if not success:
            raise HTTPException(status_code=404, detail="Project not found")
        return {"status": "success"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

class ProjectOpenRequest(BaseModel):
    project_path: str

@router.get("/discover")
async def discover(path: str) -> list[Dict[str, Any]]:
    try:
        from database.project_service import discover_projects
        return discover_projects(path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/open")
async def open_proj(req: ProjectOpenRequest) -> Dict[str, Any]:
    try:
        from database.project_service import open_project
        # Note: File lock check (TASK-007) should be handled here or before calling this
        # For now, we just open it.
        meta = open_project(req.project_path)
        
        # Get project_id from database if it's not in meta
        # Actually, let's just query it to be safe
        from database.connection import get_db, set_active_project
        conn = get_db.get_connection()
        project = conn.execute("SELECT project_id, project_name FROM projects LIMIT 1").fetchone()
        
        if project:
            set_active_project(project[0], req.project_path, project[1])
            meta["project_id"] = project[0] # Add to response for frontend
            sync_pwls_in_background(conn)
            
        return {"status": "success", "project": meta}
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Project not found")
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/close")
async def close_proj() -> Dict[str, Any]:
    from database.connection import get_db
    get_db.close()
    get_db.initialize(':memory:')
    return {"status": "success"}

@router.get("/metadata")
async def get_meta(path: str) -> Dict[str, Any]:
    try:
        from database.project_service import get_project_metadata
        return get_project_metadata(path)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/wells")
async def get_wells() -> Dict[str, Any]:
    try:
        from database.connection import get_db
        conn = get_db.get_connection()

        # 1. Fetch Wells with corrected metadata
        well_query = """
        SELECT
            w.well_id,
            w.well_name,
            (
                SELECT COUNT(DISTINCT c.curve_id)
                FROM curves c
                JOIN datasets d2 ON d2.dataset_id = c.dataset_id
                WHERE d2.well_id = w.well_id AND c.point_count > 0
            ) as curve_count,
            (
                SELECT MIN(c.depth_from)
                FROM curves c
                JOIN datasets d2 ON d2.dataset_id = c.dataset_id
                WHERE d2.well_id = w.well_id AND c.point_count > 0
            ) as depth_from,
            (
                SELECT MAX(c.depth_to)
                FROM curves c
                JOIN datasets d2 ON d2.dataset_id = c.dataset_id
                WHERE d2.well_id = w.well_id AND c.point_count > 0
            ) as depth_to,
            (
                SELECT MAX(d.date_loaded)
                FROM datasets d
                WHERE d.well_id = w.well_id
            ) as date_loaded
        FROM wells w
        WHERE w.is_active = TRUE
        ORDER BY date_loaded DESC NULLS LAST
        """
        well_rows = conn.execute(well_query).fetchall()

        # Get the global unit system for the project
        project = conn.execute("SELECT unit_system FROM projects LIMIT 1").fetchone()
        unit_system = project[0].upper() if project else "M"

        wells = []
        for wr in well_rows:
            well_id = wr[0]

            # 2. Fetch Datasets for this well (filtered for content)
            ds_query = """
            SELECT d.dataset_id, d.dataset_name, d.dataset_type
            FROM datasets d
            WHERE d.well_id = ?
            AND EXISTS (
                SELECT 1 FROM curves c
                WHERE c.dataset_id = d.dataset_id
                AND c.point_count > 0
            )
            ORDER BY d.dataset_name
            """
            ds_rows = conn.execute(ds_query, [well_id]).fetchall()

            datasets = []
            for dr in ds_rows:
                ds_id = dr[0]

                # 3. Fetch Curves for this dataset
                curve_query = """
                SELECT
                    curve_id,
                    curve_name,
                    unit_original,
                    curve_type,
                    point_count
                FROM curves
                WHERE dataset_id = ? AND point_count > 0
                ORDER BY curve_name
                """
                c_rows = conn.execute(curve_query, [ds_id]).fetchall()

                curves = []
                for cr in c_rows:
                    curves.append({
                        "curve_id": cr[0],
                        "name": cr[1],
                        "unit": cr[2],
                        "category": cr[3],
                        "point_count": cr[4]
                    })

                datasets.append({
                    "id": ds_id,
                    "name": dr[1],
                    "dataset_type": dr[2],
                    "curves": curves
                })

            wells.append({
                "well_id": well_id,
                "well_name": wr[1],
                "curve_count": wr[2],
                "depth_from": round(wr[3], 2) if wr[3] is not None else 0.0,
                "depth_to": round(wr[4], 2) if wr[4] is not None else 0.0,
                "unit_system": unit_system,
                "date_loaded": wr[5].isoformat() if wr[5] else None,
                "datasets": datasets
            })

        return {"status": "success", "wells": wells}
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/admin/cleanup-empty-curves")
async def admin_cleanup_empty_curves() -> Dict[str, Any]:
    try:
        from database.connection import get_db
        from database.project_service import cleanup_empty_datasets
        conn = get_db.get_connection()
        cleanup_empty_datasets(conn)
        return {"status": "success"}
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/wells/{well_id}")
async def delete_well(well_id: str) -> Dict[str, Any]:
    """Soft-delete a well by setting is_active = FALSE."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        existing = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Well not found")
        conn.execute("UPDATE wells SET is_active = FALSE WHERE well_id = ?", [well_id])
        
        from database.audit import log_action
        user = conn.execute("SELECT user_id, username FROM users LIMIT 1").fetchone()
        log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                   object_type="well", object_id=well_id, object_name=existing[0],
                   description=f"Soft-deleted well: {existing[0]}")
        return {"status": "success", "well_id": well_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/datasets/{dataset_id}")
async def delete_dataset(dataset_id: str) -> Dict[str, Any]:
    """Hard-delete a dataset, its curves, and all curve_data."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        existing = conn.execute("SELECT dataset_name FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Dataset not found")
        # Cascade: text_curve_data → curve_data → curves → dataset
        conn.execute("DELETE FROM text_curve_data WHERE curve_id IN (SELECT curve_id FROM curves WHERE dataset_id = ?)", [dataset_id])
        conn.execute("DELETE FROM curve_data WHERE curve_id IN (SELECT curve_id FROM curves WHERE dataset_id = ?)", [dataset_id])
        conn.execute("DELETE FROM curves WHERE dataset_id = ?", [dataset_id])
        conn.execute("DELETE FROM datasets WHERE dataset_id = ?", [dataset_id])

        from database.audit import log_action
        user = conn.execute("SELECT user_id, username FROM users LIMIT 1").fetchone()
        log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                   object_type="dataset", object_id=dataset_id, object_name=existing[0],
                   description=f"Hard-deleted dataset: {existing[0]}")
        return {"status": "success", "dataset_id": dataset_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.delete("/curves/{curve_id}")
async def delete_curve(curve_id: str) -> Dict[str, Any]:
    """Hard-delete a curve and its curve_data."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        existing = conn.execute("SELECT curve_name FROM curves WHERE curve_id = ?", [curve_id]).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Curve not found")
        # Cascade: text_curve_data → curve_data → curves
        conn.execute("DELETE FROM text_curve_data WHERE curve_id = ?", [curve_id])
        conn.execute("DELETE FROM curve_data WHERE curve_id = ?", [curve_id])
        conn.execute("DELETE FROM curves WHERE curve_id = ?", [curve_id])

        from database.audit import log_action
        user = conn.execute("SELECT user_id, username FROM users LIMIT 1").fetchone()
        log_action(conn, user_id=user[0], username=user[1], action_type="delete",
                   object_type="curve", object_id=curve_id, object_name=existing[0],
                   description=f"Hard-deleted curve: {existing[0]}")
        return {"status": "success", "curve_id": curve_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/text-curve-data/{curve_id}/{depth}")
async def delete_text_curve_row(
    curve_id: str,
    depth: float
) -> Dict[str, Any]:
    """Delete a single row from text_curve_data (e.g., one formation top)."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        deleted = conn.execute(
            "DELETE FROM text_curve_data WHERE curve_id = ? AND depth = ?",
            [curve_id, depth]
        ).rowcount
        if deleted == 0:
            raise HTTPException(404, "Row not found")
        return {"deleted": deleted}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/text-curve-data/{curve_id}")
async def get_text_curve_data(curve_id: str) -> Dict[str, Any]:
    """Get all text curve data for a curve (e.g., all formation tops)."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute(
            "SELECT depth, value FROM text_curve_data WHERE curve_id = ? ORDER BY depth",
            [curve_id]
        ).fetchall()
        tops = [{"depth": row[0], "value": row[1]} for row in rows]
        return {"tops": tops}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/formation-tops/{well_id}")
async def get_formation_tops(well_id: str) -> Dict[str, Any]:
    """Compatibility endpoint: get formation tops from new dataset model."""
    try:
        from database.connection import get_db
        conn = get_db.get_connection()
        rows = conn.execute("""
            SELECT tcd.depth, tcd.value
            FROM text_curve_data tcd
            JOIN curves c ON tcd.curve_id = c.curve_id
            JOIN datasets d ON c.dataset_id = d.dataset_id
            WHERE d.well_id = ?
            AND d.dataset_type = 'formation_tops'
            AND c.curve_name = 'TOPS'
            ORDER BY tcd.depth ASC
        """, [well_id]).fetchall()
        return {
            "formation_tops": [
                {"depth": r[0], "formation_name": r[1]}
                for r in rows
            ]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
