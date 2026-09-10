from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class CrossplotOpenInput(BaseModel):
    well_ids: list[str] = Field(default_factory=list)
    dataset_ids: list[str] = Field(default_factory=list)
    x_term: str | None = None
    y_term: str | None = None
    color_term: str | None = None
    chart_name: str | None = None
    color_by: Literal["depth", "well", "curve", "quality"] = "well"
    show_mineral_lines: bool = False
    show_x_hist: bool = True
    show_y_hist: bool = True
    zone_dataset_name: str | None = None
    zone_names: list[str] = Field(default_factory=list)

    @field_validator("well_ids", "dataset_ids", "zone_names", mode="before")
    @classmethod
    def _csv_list(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


class CrossplotDatasetInput(BaseModel):
    chart_id: str | None = None
    well_ids: list[str] = Field(default_factory=list)
    dataset_ids: list[str] = Field(default_factory=list)
    mode: Literal["replace", "append"] = "replace"

    @field_validator("well_ids", "dataset_ids", mode="before")
    @classmethod
    def _scope_list(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


class CrossplotAxesInput(BaseModel):
    chart_id: str | None = None
    x_term: str | None = None
    y_term: str | None = None
    color_term: str | None = None
    color_by: Literal["depth", "well", "curve", "quality"] | None = None


class CrossplotDisplayInput(BaseModel):
    chart_id: str | None = None
    show_mineral_lines: bool | None = None
    show_x_hist: bool | None = None
    show_y_hist: bool | None = None
    point_size: int | None = None
    point_shape: str | None = None
    filtered_opacity: int | None = None
    point_border_width: int | None = None
    point_border_color: str | None = None
    selection_tool: Literal["pan", "box", "brush", "polygon", "lasso"] | None = None
    x_log: bool | None = None
    y_log: bool | None = None
    x_reversed: bool | None = None
    y_reversed: bool | None = None
    x_min: float | None = None
    x_max: float | None = None
    y_min: float | None = None
    y_max: float | None = None


class CrossplotIntervalInput(BaseModel):
    chart_id: str | None = None
    interval_mode: Literal["full", "zones"]
    zone_dataset_name: str | None = None
    zone_names: list[str] = Field(default_factory=list)

    @field_validator("zone_names", mode="before")
    @classmethod
    def _zone_names(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


class CrossplotFilterInput(BaseModel):
    chart_id: str | None = None
    type: Literal["depth_range", "formation", "cluster", "curve_expression", "well"]
    label: str | None = None
    enabled: bool = True
    logic: Literal["AND", "OR"] = "AND"
    inverted: bool = False
    color: str | None = None
    depth_from: float | None = None
    depth_to: float | None = None
    formation_names: list[str] = Field(default_factory=list)
    cluster_curve_term: str | None = None
    cluster_ids: list[int] = Field(default_factory=list)
    expression_curve_term: str | None = None
    conditions: list[dict[str, Any]] = Field(default_factory=list)
    well_ids: list[str] = Field(default_factory=list)

    @field_validator("formation_names", "well_ids", mode="before")
    @classmethod
    def _string_lists(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


class CrossplotTrendlineInput(BaseModel):
    chart_id: str | None = None
    kind: str
    apply_to: str = "all"
    degree: int | None = None
    confidence_interval: float | None = None
    equation: str | None = None


class CrossplotEndpointInput(BaseModel):
    chart_id: str | None = None
    input_term: str = Field(description="Curve/input name to edit, for example NPHI.")
    endpoint_term: str = Field(description="Endpoint name to edit, for example shale.")
    value: float
    scope: Literal["all", "active_row"] = "all"
    commit: bool = True
