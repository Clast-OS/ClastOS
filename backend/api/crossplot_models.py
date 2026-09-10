from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, Field


class ResolveCurveRequest(BaseModel):
    well_ids: list[str]
    dataset_ids: list[str] = Field(default_factory=list)
    term: str


class TrendlineClassicalRequest(BaseModel):
    well_ids: list[str]
    dataset_ids: list[str] = Field(default_factory=list)
    x_curve: str
    y_curve: str
    zone_dataset_name: Optional[str] = None
    zone_names: list[str] = Field(default_factory=list)
    trendline_type: str
    degree: Optional[int] = None
    filters: list[dict] = Field(default_factory=list)
    apply_to: str = "all"
    depths: Optional[list[str]] = None
    confidence_interval: float = 0.0
    equation: Optional[str] = Field(default=None, max_length=200)


class TrendlineMLRequest(BaseModel):
    well_ids: list[str]
    dataset_ids: list[str] = Field(default_factory=list)
    x_curve: str
    y_curve: str
    zone_dataset_name: Optional[str] = None
    zone_names: list[str] = Field(default_factory=list)
    filters: list[dict] = Field(default_factory=list)
    apply_to: str = "all"
    depths: Optional[list[str]] = None
    algorithm: str
    hyperparameters: dict = Field(default_factory=dict)
    cross_validate: bool = True
    cv_folds: int = 5
    save_as_workflow_node: bool = False
