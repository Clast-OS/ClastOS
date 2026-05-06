from typing import Optional
from pydantic import BaseModel

from workflow.spec import WorkflowSpec


class WorkflowRunRequest(BaseModel):
    spec: WorkflowSpec
    node_id: Optional[str] = None
