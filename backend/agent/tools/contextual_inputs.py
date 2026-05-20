from typing import Any

from pydantic import BaseModel


class ActiveWellInput(BaseModel):
    well_id: str | None = None


class ActiveDatasetInput(BaseModel):
    dataset_id: str | None = None


class ActiveZoneCreateInput(ActiveWellInput):
    name: str
    kind: str = "zonation"
    envelope_top_md: float | None = None
    envelope_base_md: float | None = None
    description: str | None = None


class ActiveZonePatchInput(ActiveDatasetInput):
    name: str | None = None
    description: str | None = None


class ActiveZoneEditInput(ActiveDatasetInput):
    ops: list[dict[str, Any]]
    base_seq: int = 0
    actor: str = "agent"


class ActiveUndoZoneEditInput(ActiveDatasetInput):
    actor: str = "agent"
