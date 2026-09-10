from __future__ import annotations

from typing import Any

from pydantic import AliasChoices, BaseModel, ConfigDict, Field
from workflow.spec import OutputConfigSpec


class UserNodeRunInput(BaseModel):
    context: dict[str, Any] = Field(default_factory=dict)
    inputs: dict[str, Any] = Field(default_factory=dict)
    params: dict[str, Any] = Field(default_factory=dict)
    timeout_seconds: float = Field(default=10.0, ge=0.1, le=300.0)


class UserNodeRunResult(BaseModel):
    node_id: str
    status: str
    outputs: dict[str, Any] | None = None
    console: str | None = None
    traceback: str | None = None
    duration_ms: float
    validation_errors: list[str] = Field(default_factory=list)
    persisted_outputs: list[dict[str, Any]] = Field(default_factory=list)


class UserNodePersistInput(UserNodeRunInput):
    model_config = ConfigDict(populate_by_name=True)
    curve_name: str | None = Field(default=None, validation_alias=AliasChoices("curveName", "curve_name"))
    write_enabled: bool = Field(default=True, validation_alias=AliasChoices("writeEnabled", "write_enabled"))
    output_config: OutputConfigSpec = Field(
        default_factory=OutputConfigSpec,
        validation_alias=AliasChoices("outputConfig", "output_config"),
    )


class UserNodeScopedRunInput(BaseModel):
    scope: dict[str, Any] = Field(default_factory=dict)
    params: dict[str, Any] = Field(default_factory=dict)
    timeout_seconds: float = Field(default=10.0, ge=0.1, le=300.0)


class UserNodeScopedPersistInput(UserNodeScopedRunInput):
    model_config = ConfigDict(populate_by_name=True)
    curve_name: str | None = Field(default=None, validation_alias=AliasChoices("curveName", "curve_name"))
    write_enabled: bool = Field(default=True, validation_alias=AliasChoices("writeEnabled", "write_enabled"))
    output_config: OutputConfigSpec = Field(
        default_factory=OutputConfigSpec,
        validation_alias=AliasChoices("outputConfig", "output_config"),
    )
