from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from .crossplot_schemas import (
    CrossplotAxesInput,
    CrossplotDatasetInput,
    CrossplotDisplayInput,
    CrossplotFilterInput,
    CrossplotIntervalInput,
    CrossplotOpenInput,
    CrossplotTrendlineInput,
)
from .histogram_schemas import HistogramDatasetInput, HistogramOpenInput


class WellIdInput(BaseModel):
    well_id: str


class CurveIdInput(BaseModel):
    curve_id: str


class PathInput(BaseModel):
    path: str


class ProjectPathInput(BaseModel):
    project_path: str


class CurveDataInput(BaseModel):
    curve_id: str
    depth_from: float | None = None
    depth_to: float | None = None
    max_points: int = 1000


class CurveDisplayInput(BaseModel):
    curve_name: str
    existing_colors: list[str] = Field(default_factory=list)


class DatasetIdInput(BaseModel):
    dataset_id: str


class JournalInput(DatasetIdInput):
    limit: int = 50
    offset: int = 0


class ResolveColumnsInput(BaseModel):
    columns: list[str]
    dataset_type: str | None = None


class BrowsePwlsInput(BaseModel):
    parent_id: str | None = None


class LearnAliasInput(BaseModel):
    original_name: str
    standard_mnemonic: str
    source: str = "agent"


class CrossplotDataInput(BaseModel):
    well_ids: list[str]
    x_curve: str
    y_curve: str
    color_curve: str | None = None
    depth_from: float | None = None
    depth_to: float | None = None

    @field_validator("well_ids", mode="before")
    @classmethod
    def _well_ids(cls, value):
        if isinstance(value, str):
            return [item.strip() for item in value.split(",") if item.strip()]
        return value


class CrossplotResolveInput(BaseModel):
    term: str = ""
    well_ids: list[str] = Field(default_factory=list)


class CrossplotLinesInput(BaseModel):
    x_curve: str
    y_curve: str


class CanvasIdInput(BaseModel):
    canvas_id: str


class CanvasInput(CanvasIdInput):
    name: str
    canvas_json: dict[str, Any]


class FileIdInput(BaseModel):
    file_id: str


class VaultStoreInput(BaseModel):
    source_file_path: str
    well_id: str | None = None


class FolderLoadInput(BaseModel):
    folder_path: str | None = None
    dry_run: bool = False


class AnalyzeLasInput(BaseModel):
    vault_file_path: str


class InventoryDlisInput(BaseModel):
    well_hints: dict[str, str] = Field(default_factory=dict)
    family_hints: dict[str, list[str]] = Field(default_factory=dict)


class AnalyzeDlisInput(BaseModel):
    vault_file_path: str
    logical_file_index: int = 0
    frame_name: str | None = None


class CommitLogInput(BaseModel):
    vault_file_path: str
    file_name: str
    logical_file_index: int | None = None
    frame_name: str | None = None


class ImportCommitInput(BaseModel):
    dataset_type: str
    file_name: str
    lab_vendor: str | None = None
    well_id: str | None = None
    columns: list[str]
    mapping: list[dict[str, Any]]
    rows: list[dict[str, Any]]
    force: bool = False


class RenameWellInput(WellIdInput):
    new_name: str


class RenameDatasetInput(DatasetIdInput):
    new_name: str


class RenameCurveInput(CurveIdInput):
    new_name: str


class RenameZoneDatasetInput(DatasetIdInput):
    new_name: str


class UpdateCurveMeasurementInput(CurveIdInput):
    measurement: str | None = None


class ViewInput(BaseModel):
    view: Literal["home", "wellCanvas", "analysis", "workflow", "settings"]


class NavigateWellInput(WellIdInput):
    well_name: str | None = None


class ZoneCreateInput(WellIdInput):
    name: str
    kind: str = "zonation"
    envelope_top_md: float | None = None
    envelope_base_md: float | None = None
    description: str | None = None


class ZonePatchInput(DatasetIdInput):
    name: str | None = None
    description: str | None = None


class ZoneEditInput(DatasetIdInput):
    ops: list[dict[str, Any]]
    base_seq: int = 0
    actor: str = "agent"


class UndoZoneEditInput(DatasetIdInput):
    actor: str = "agent"


__all__ = [
    "AnalyzeLasInput", "AnalyzeDlisInput", "BrowsePwlsInput", "CanvasIdInput", "CanvasInput", "CrossplotDataInput",
    "CrossplotLinesInput", "CrossplotResolveInput", "CrossplotOpenInput", "CrossplotDatasetInput",
    "CrossplotAxesInput", "CrossplotDisplayInput", "CrossplotIntervalInput", "CrossplotFilterInput",
    "CrossplotTrendlineInput", "CurveDataInput", "CurveDisplayInput", "HistogramDatasetInput", "HistogramOpenInput",
    "CurveIdInput", "CommitLogInput", "DatasetIdInput", "FileIdInput", "FolderLoadInput", "ImportCommitInput", "InventoryDlisInput", "JournalInput",    "LearnAliasInput", "NavigateWellInput", "PathInput", "ProjectPathInput", "RenameCurveInput",
    "RenameDatasetInput", "RenameWellInput", "RenameZoneDatasetInput", "ResolveColumnsInput",
    "UndoZoneEditInput",
    "UpdateCurveMeasurementInput", "VaultStoreInput", "ViewInput",
    "WellIdInput", "ZoneCreateInput", "ZoneEditInput", "ZonePatchInput",
]
