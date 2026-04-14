from __future__ import annotations

import hashlib
import json
import time
import uuid
from typing import Any, Dict, Optional

from pydantic import BaseModel, Field

from workflow.spec import WorkflowSpec


class NodeRunRecord(BaseModel):
    node_id: str
    status: str = "idle"
    started_at: Optional[float] = None
    finished_at: Optional[float] = None
    duration_ms: Optional[float] = None
    outputs: dict[str, Any] = Field(default_factory=dict)
    error: Optional[Dict[str, str]] = None
    skill_snapshot: Optional[str] = None


class RunRecord(BaseModel):
    run_id: str
    workflow_id: Optional[str] = None
    workflow_name: str
    status: str = "idle"
    created_at: float
    finished_at: Optional[float] = None
    spec_hash: str
    nodes: list[NodeRunRecord]


def hash_spec(spec: WorkflowSpec) -> str:
    payload = json.dumps(spec.model_dump(mode="json"), sort_keys=True)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def new_run_record(spec: WorkflowSpec) -> RunRecord:
    nodes = [NodeRunRecord(node_id=node.id) for node in spec.nodes]
    return RunRecord(
        run_id=str(uuid.uuid4()),
        workflow_id=spec.id,
        workflow_name=spec.name,
        status="running",
        created_at=time.time(),
        spec_hash=hash_spec(spec),
        nodes=nodes,
    )
