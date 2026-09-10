from api.errors import server_error
from fastapi import APIRouter, HTTPException

from api.workflow_models import (
    WorkflowDocumentRequest,
    WorkflowDocumentResponse,
    WorkflowRunRequest,
    WorkflowSummaryResponse,
)
from database.connection import get_db
from services.service_errors import ActiveProjectRequiredError
from services.workflow_library import (
    delete_saved_workflow,
    get_saved_workflow,
    list_saved_workflows,
    save_workflow,
)
from workflow import get_manifest, run_store, run_workflow

router = APIRouter(prefix="/workflow", tags=["workflow"])


def _workflow_error(exc: Exception) -> HTTPException:
    if isinstance(exc, ActiveProjectRequiredError):
        return HTTPException(status_code=400, detail=str(exc))
    if isinstance(exc, FileNotFoundError):
        return HTTPException(status_code=404, detail=str(exc))
    return server_error(exc)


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


@router.get("/instances", response_model=list[WorkflowSummaryResponse])
def get_saved_workflow_instances() -> list[WorkflowSummaryResponse]:
    try:
        return [WorkflowSummaryResponse(**item) for item in list_saved_workflows()]
    except Exception as exc:
        raise _workflow_error(exc) from exc


@router.get("/instances/{workflow_id}", response_model=WorkflowDocumentResponse)
def get_saved_workflow_instance(workflow_id: str) -> WorkflowDocumentResponse:
    try:
        return WorkflowDocumentResponse(**get_saved_workflow(workflow_id))
    except Exception as exc:
        raise _workflow_error(exc) from exc


@router.put("/instances/{workflow_id}", response_model=WorkflowDocumentResponse)
def put_saved_workflow_instance(
    workflow_id: str, request: WorkflowDocumentRequest
) -> WorkflowDocumentResponse:
    try:
        if request.workflow_id != workflow_id:
            raise HTTPException(status_code=400, detail="Workflow id mismatch.")
        return WorkflowDocumentResponse(**save_workflow(workflow_id, request.name, request.workflow_json))
    except HTTPException:
        raise
    except Exception as exc:
        raise _workflow_error(exc) from exc


@router.delete("/instances/{workflow_id}")
def delete_saved_workflow_instance(workflow_id: str):
    try:
        delete_saved_workflow(workflow_id)
        return {"status": "success"}
    except Exception as exc:
        raise _workflow_error(exc) from exc
