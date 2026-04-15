"""Pydantic models for zone API endpoints."""
from typing import Optional
from pydantic import BaseModel


class CreateDatasetBody(BaseModel):
    well_id: str
    name: str
    kind: str = "custom"
    envelope_top_md: float
    envelope_base_md: float
    description: Optional[str] = None


class PatchDatasetBody(BaseModel):
    name: Optional[str] = None
    kind: Optional[str] = None
    description: Optional[str] = None
    color_palette: Optional[str] = None


class EditOpsBody(BaseModel):
    ops: list
    base_seq: int
    actor: Optional[str] = None
