from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class DepthRange(BaseModel):
    top: float | None = None
    base: float | None = None
    unit: str | None = None


class TrackScale(BaseModel):
    curve_id: str
    curve_name: str | None = None
    min: float | None = None
    max: float | None = None
    unit: str | None = None
    scale_type: str | None = None
    reversed: bool = False


class ProjectContext(BaseModel):
    project_id: str | None = None
    active_project_name: str | None = None
    working_directory: str | None = None
    unit_system: str | None = None
    active_view: str | None = None


class ActiveHierarchy(BaseModel):
    well_id: str | None = None
    well_name: str | None = None
    dataset_id: str | None = None
    selected_zone_id: str | None = None
    selected_curve_id: str | None = None
    selected_curve_name: str | None = None
    selected_workflow_node_id: str | None = None
    canvas_id: str | None = None


class ViewportState(BaseModel):
    active_canvas_id: str | None = None
    visible_curve_ids: list[str] = Field(default_factory=list)
    track_scales: dict[str, TrackScale] = Field(default_factory=dict)
    depth_range: DepthRange = Field(default_factory=DepthRange)


class SelectionContext(BaseModel):
    active_workflow_id: str | None = None
    selected_node_id: str | None = None
    properties_type: str | None = None
    properties_target_id: str | None = None
    selected_depth_range: DepthRange = Field(default_factory=DepthRange)


class AppLifecycle(BaseModel):
    is_dirty: bool = False
    pending_edits_exist: bool = False


class UIStateSnapshot(BaseModel):
    snapshot_version: int = 1
    snapshot_id: str
    created_at: str
    source: Literal["passive", "send_atomic"]
    project_context: ProjectContext = Field(default_factory=ProjectContext)
    active_hierarchy: ActiveHierarchy = Field(default_factory=ActiveHierarchy)
    viewport_state: ViewportState = Field(default_factory=ViewportState)
    selection_context: SelectionContext = Field(default_factory=SelectionContext)
    app_lifecycle: AppLifecycle = Field(default_factory=AppLifecycle)


class AgentContextReset(BaseModel):
    project_id: str | None = None
