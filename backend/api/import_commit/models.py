from __future__ import annotations

from typing import Any, Optional

from pydantic import BaseModel


class ImportColumnRef(BaseModel):
    source_column: str
    measurement: Optional[str] = None
    pwls_guid: Optional[str] = None
    canonical_unit: Optional[str] = None
    source_unit: Optional[str] = None
    confidence: float = 0.0
    resolved_via: str = "unresolved"


class ImportCommitRequest(BaseModel):
    dataset_type: str
    file_name: str
    lab_vendor: Optional[str] = None
    well_id: Optional[str] = None
    columns: list[str]
    mapping: list[ImportColumnRef]
    rows: list[dict[str, Any]]
    force: bool = False


class FingerprintLookupRequest(BaseModel):
    columns: list[str]
