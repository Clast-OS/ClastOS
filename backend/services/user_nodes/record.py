from __future__ import annotations

from pydantic import BaseModel, Field

from .models import AgentPermission, NodeInput, NodeMethod, NodeOutput, NodeParam, NodeScope


class UserNodeRecord(BaseModel):
    id: str
    name: str
    category: str
    scope: NodeScope
    version: str
    code_hash: str | None
    python_entry: str
    python_path: str
    contract_path: str
    inputs: list[NodeInput] = Field(default_factory=list)
    outputs: list[NodeOutput] = Field(default_factory=list)
    params: list[NodeParam] = Field(default_factory=list)
    methods: list[NodeMethod] = Field(default_factory=list)
    wiki_page_path: str | None = None
    active: bool
    valid: bool
    errors: list[str] = Field(default_factory=list)
    agent_execution_permission: AgentPermission
    agent_visible: bool
