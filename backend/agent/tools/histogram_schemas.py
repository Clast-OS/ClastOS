from typing import Literal

from pydantic import BaseModel, Field, field_validator


class HistogramOpenInput(BaseModel):
    well_ids: list[str] = Field(default_factory=list)
    dataset_ids: list[str] = Field(default_factory=list)
    curve_term: str
    chart_name: str | None = None
    zone_dataset_name: str | None = None
    zone_names: list[str] = Field(default_factory=list)
    bin_count: int = Field(default=50, ge=5, le=200)
    normalize: Literal["count", "percent"] = "count"
    group_mode: Literal["well", "combined"] = "well"
    render_mode: Literal["bars", "line"] = "bars"
    x_log: bool = False
    x_min: float | None = None
    x_max: float | None = None

    @field_validator("well_ids", "dataset_ids", "zone_names", mode="before")
    @classmethod
    def _csv_list(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


class HistogramDatasetInput(BaseModel):
    document_id: str | None = None
    well_ids: list[str] = Field(default_factory=list)
    dataset_ids: list[str] = Field(default_factory=list)
    mode: Literal["replace", "append"] = "replace"

    @field_validator("well_ids", "dataset_ids", mode="before")
    @classmethod
    def _scope_list(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value
