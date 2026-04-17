from __future__ import annotations

from typing import Any, Optional

from pydantic import AliasChoices, BaseModel, Field, ConfigDict


class OutputConfigSpec(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    target: str = "parent"
    dataset_name: str = Field(
        default="",
        validation_alias=AliasChoices("datasetName", "dataset_name"),
    )
    suffix: str = ""
    on_conflict: str = Field(
        default="overwrite",
        validation_alias=AliasChoices("onConflict", "on_conflict"),
    )


class NodeSpec(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: str
    type: str
    config: dict[str, Any] = Field(default_factory=dict)
    skill: Optional[str] = None
    output_config: OutputConfigSpec = Field(
        default_factory=OutputConfigSpec,
        validation_alias=AliasChoices("outputConfig", "output_config"),
    )


class EdgeSpec(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    id: Optional[str] = None
    source_node_id: str = Field(
        validation_alias=AliasChoices("sourceNodeId", "source_node_id"),
    )
    source_port_id: str = Field(
        validation_alias=AliasChoices("sourcePortId", "source_port_id"),
    )
    target_node_id: str = Field(
        validation_alias=AliasChoices("targetNodeId", "target_node_id"),
    )
    target_port_id: str = Field(
        validation_alias=AliasChoices("targetPortId", "target_port_id"),
    )


class WorkflowSpec(BaseModel):
    model_config = ConfigDict(populate_by_name=True)
    schema_version: int = Field(
        default=1,
        validation_alias=AliasChoices("schemaVersion", "schema_version"),
    )
    id: Optional[str] = None
    name: str = "Workflow"
    nodes: list[NodeSpec]
    edges: list[EdgeSpec] = Field(default_factory=list)
