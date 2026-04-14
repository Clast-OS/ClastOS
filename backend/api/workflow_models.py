from pydantic import BaseModel

from workflow.spec import WorkflowSpec


class WorkflowRunRequest(BaseModel):
    spec: WorkflowSpec
