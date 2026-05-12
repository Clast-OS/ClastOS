from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

NodeScope = Literal["global", "project"]
AgentPermission = Literal["prepare_only", "run_with_approval", "auto_run"]
ValueType = Literal["string", "number", "boolean", "select"]
IoType = Literal["Curve", "DataFrame", "Well", "Project", "Dataset", "Table", "Summary"]


class NodeRequirement(BaseModel):
    dataset_types: list[str] = Field(default_factory=list)
    measurements: list[str] = Field(default_factory=list)
    curve_names: list[str] = Field(default_factory=list)


class NodeInput(BaseModel):
    id: str
    label: str
    type: IoType
    required: bool = True
    multiple: bool = False
    requirements: NodeRequirement = Field(default_factory=NodeRequirement)


class NodeOutput(BaseModel):
    id: str
    label: str
    type: IoType
    unit: str | None = None
    measurement: str | None = None


class NodeParam(BaseModel):
    id: str
    label: str
    type: ValueType
    default: str | float | bool | None = None
    unit: str | None = None
    min: float | None = None
    max: float | None = None
    options: list[str] = Field(default_factory=list)
    scope: str | None = None
    method: str | None = None
    endpoint: Literal["min", "max"] | None = None


class NodeMethod(BaseModel):
    id: str
    label: str
    params: list[str] = Field(default_factory=list)


class UserNodeContract(BaseModel):
    id: str
    name: str
    category: str = "User"
    version: str = "0.1.0"
    python_path: str
    python_entry: str = "run"
    inputs: list[NodeInput] = Field(default_factory=list)
    outputs: list[NodeOutput] = Field(default_factory=list)
    params: list[NodeParam] = Field(default_factory=list)
    methods: list[NodeMethod] = Field(default_factory=list)
    wiki_page_path: str | None = None
    python_source: str | None = None
    wiki_source: str | None = None
    active: bool = False
    agent_execution_permission: AgentPermission = "run_with_approval"
