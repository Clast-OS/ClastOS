"""Curve API request/response models."""
from __future__ import annotations
from typing import Any, Dict, List, Optional
from pydantic import BaseModel


class CurveMetadataResponse(BaseModel):
    curve_id: str
    curve_name: str
    curve_name_original: Optional[str]
    unit: str
    curve_type: str
    depth_from: float
    depth_to: float
    point_count: int
    min_value: Optional[float]
    max_value: Optional[float]
    mean_value: Optional[float]
    depth_type: str
    dataset_name: str
    pwls_property_id: Optional[str]
    quantity_type: Optional[str]
    display_defaults: Dict[str, Any]


class CurveDataResponse(BaseModel):
    curve_id: str
    curve_name: str
    unit: str
    depth_from: float
    depth_to: float
    depth: list[float]
    value: List[Optional[float]]
    quality_flags: List[int]
    point_count: int
    min_value: Optional[float]
    max_value: Optional[float]
    null_count: int
    sampled: bool
    sample_ratio: float


class WellDepthRangeResponse(BaseModel):
    well_id: str
    well_name: str
    depth_from: float
    depth_to: float
    unit_system: str
    primary_curve_count: int


class SetActiveProjectRequest(BaseModel):
    project_path: str


class CurveDisplayDefaultsRequest(BaseModel):
    curve_name: str
    existing_colors: List[str] = []


class PwlsStatusResponse(BaseModel):
    properties_count: int
    last_synced: Optional[str]
    aliases_count: int
    display_defaults_count: int


class PwlsSyncResponse(PwlsStatusResponse):
    synced: int
    failed: bool
    error: Optional[str]
