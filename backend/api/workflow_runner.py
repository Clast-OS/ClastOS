from fastapi import APIRouter, HTTPException

from api.workflow_models import WorkflowRunRequest
from database.connection import get_db
from workflow import get_manifest, run_store, run_workflow

router = APIRouter(prefix="/workflow", tags=["workflow"])


@router.get("/manifest")
def get_workflow_manifest():
    return {"nodes": get_manifest()}


@router.post("/run")
def post_workflow_run(req: WorkflowRunRequest):
    try:
        with get_db.locked_connection() as conn:
            record = run_workflow(conn, req.spec, node_id=req.node_id)
        return run_store.put(record)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get("/run/{run_id}")
def get_workflow_run(run_id: str):
    record = run_store.get(run_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Run not found")
    return record
