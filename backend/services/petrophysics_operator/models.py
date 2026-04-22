from __future__ import annotations

from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator, model_validator

from petrophysics.equations.vshale import METHODS


class VshaleOperatorInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    gr_min: float = Field(..., description="Clean sand baseline value.")
    gr_max: float = Field(..., description="Shale baseline value.")
    method: str = Field("linear", description="Vshale calculation method.")
    well_names_or_ids: list[str] = Field(
        ...,
        min_length=1,
        validation_alias=AliasChoices(
            "well_names_or_ids", "well_ids", "well_name", "well_names", "well_id", "wells"
        ),
        description="Required. Well names, UUIDs, or ['all'] for project-wide execution.",
    )
    output_dataset: str = Field("Vsh_Results", description="Name of the output dataset.")

    @field_validator("method")
    @classmethod
    def validate_method(cls, value: str) -> str:
        if value not in METHODS:
            raise ValueError(f"Unknown Vshale method: {value}")
        return value

    @field_validator("well_names_or_ids", mode="before")
    @classmethod
    def coerce_targets(cls, value):
        return [] if value is None else [value] if isinstance(value, str) else value

    @field_validator("well_names_or_ids")
    @classmethod
    def normalize_all_wells(cls, value: list[str]) -> list[str]:
        return ["all"] if any(str(item).strip().lower() == "all" for item in value) else value

    @field_validator("output_dataset")
    @classmethod
    def validate_output_dataset(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("output_dataset is required")
        return cleaned

    @model_validator(mode="after")
    def validate_bounds(self) -> "VshaleOperatorInput":
        if self.gr_max <= self.gr_min:
            raise ValueError("gr_max must be greater than gr_min")
        return self


class VshaleWellResult(BaseModel):
    well_name: str
    dataset_name: str
    method: str
    gr_min_used: float
    gr_max_used: float
    point_count: int


class OperatorFailure(BaseModel):
    well_name: str
    error: str


class OperatorSummary(BaseModel):
    run_id: str
    status: Literal["success", "partial_failure", "no_data"]
    wells_processed: int
    curves_created: int
    results: list[VshaleWellResult] = Field(default_factory=list)
    failures: list[OperatorFailure] = Field(default_factory=list)
