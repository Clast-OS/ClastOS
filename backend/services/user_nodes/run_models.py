from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field


class UserNodeRunInput(BaseModel):
    context: dict[str, Any] = Field(default_factory=dict)
    inputs: dict[str, Any] = Field(default_factory=dict)
    params: dict[str, Any] = Field(default_factory=dict)
    timeout_seconds: float = 10.0


class UserNodeRunResult(BaseModel):
    node_id: str
    status: str
    outputs: dict[str, Any] | None = None
    traceback: str | None = None
    duration_ms: float
    validation_errors: list[str] = Field(default_factory=list)
