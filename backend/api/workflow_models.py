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


class SavedModelRequest(BaseModel):
    model_id: str
    name: str
    model_json: dict[str, Any]
    summary_json: Optional[dict[str, Any]] = None


class SavedModelResponse(BaseModel):
    model_id: str
    project_id: str
    name: str
    algorithm: str
    target: str
    summary_json: Optional[dict[str, Any]] = None
    created_at: str | None = None
    updated_at: str | None = None
    model_json: Optional[dict[str, Any]] = None


class SavedModelSummary(BaseModel):
    model_id: str
    name: str
    algorithm: str
    target: str
    summary_json: Optional[dict[str, Any]] = None
    created_at: str | None = None
    updated_at: str | None = None
