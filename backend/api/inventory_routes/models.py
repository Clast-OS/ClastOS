from __future__ import annotations

from pydantic import BaseModel


class InventoryPreviewRequest(BaseModel):
    well_ids: list[str] | None = None
    field_ids: list[str] | None = None
    dataset_ids: list[str] | None = None
    measurements: list[str] | None = None


class ResolveColumnsRequest(BaseModel):
    columns: list[str]
    dataset_type: str | None = None
    lab_vendor: str | None = None


class LearnAliasRequest(BaseModel):
    raw_name: str
    measurement: str
    dataset_type: str | None = None
    lab_vendor: str | None = None
    added_by: str | None = None
