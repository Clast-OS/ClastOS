from datetime import datetime
from typing import List, Optional, Literal
from pydantic import BaseModel, Field

class ScopeRequirement(BaseModel):
    axis: Literal["measurement", "mnemonic"]
    value: str
    source: Optional[Literal["vshale_hint", "user_node_hint", "ml_hint", "manual_override"]] = None

class ScopeIntervalSelection(BaseModel):
    mode: Literal["full_dataset", "zones"]
    zonation_dataset_id: Optional[str] = None
    zone_ids: List[str] = []

class ScopeSelection(BaseModel):
    well_ids: List[str]
    dataset_name_filter: List[str]   # [] = all dataset names; ["Raw LAS"] = only Raw LAS
    curve_name_filter: List[str]     # [] = no curves; populated explicitly by the user
    interval: ScopeIntervalSelection

class ResolvedZone(BaseModel):
    zone_id: str
    zone_name: str
    top_md: float
    base_md: float

class ResolvedScopeRow(BaseModel):
    well_id: str
    well_name: str
    dataset_id: str
    dataset_name: str
    curve_id: str
    curve_name: str
    standard_mnemonic: Optional[str] = None
    measurement: Optional[str] = None
    point_count: int
    depth_range_md: List[float] = Field(..., min_length=2, max_length=2)
    zones: List[ResolvedZone] = []

class ScopeReadiness(BaseModel):
    status: Literal["ready", "warning", "blocked"]
    blockers: List[str] = []
    warnings: List[str] = []

class ScopeV1Contract(BaseModel):
    contract_version: str = "1.0"
    node: str = "scope"
    emitted_at: datetime
    requirement: ScopeRequirement
    requirements: List[ScopeRequirement] = []
    selection: ScopeSelection
    resolved: List[ResolvedScopeRow]
    readiness: ScopeReadiness
    summary: str
