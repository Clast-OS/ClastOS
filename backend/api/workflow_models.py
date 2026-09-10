from typing import Any, Optional
from pydantic import BaseModel

from workflow.spec import WorkflowSpec


class WorkflowRunRequest(BaseModel):
    spec: WorkflowSpec
    node_id: Optional[str] = None


class WorkflowDocumentRequest(BaseModel):
    workflow_id: str
    name: str
    workflow_json: dict[str, Any]


class WorkflowDocumentResponse(BaseModel):
    workflow_id: str
    project_id: str
    name: str
    workflow_json: dict[str, Any]
    scope: str
    status: str
    created_at: str | None = None


class WorkflowSummaryResponse(BaseModel):
    workflow_id: str
    name: str
    status: str
    created_at: str | None = None
