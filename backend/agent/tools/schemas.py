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


__all__ = ["CurveDataInput", "CurveDisplayInput", "VshaleOperatorInput", "WellIdInput"]
