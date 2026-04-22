from pydantic import BaseModel, Field

from services.petrophysics_operator import VshaleOperatorInput


class WellIdInput(BaseModel):
    well_id: str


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


class CanvasIdInput(BaseModel):
    canvas_id: str


class FileIdInput(BaseModel):
    file_id: str


__all__ = [
    "BrowsePwlsInput", "CanvasIdInput", "CurveDataInput", "CurveDisplayInput", "DatasetIdInput",
    "FileIdInput", "JournalInput", "ResolveColumnsInput", "VshaleOperatorInput", "WellIdInput",
]
