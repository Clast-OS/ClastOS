from typing import Any, Literal

from pydantic import BaseModel, field_validator, model_validator


class ActiveWellInput(BaseModel):
    well_id: str | None = None


class ActiveDatasetInput(BaseModel):
    dataset_id: str | None = None


class ActiveZoneCreateInput(ActiveWellInput):
    name: str
    kind: Literal["working", "geology", "completion", "custom", "zonation"] = "zonation"
    envelope_top_md: float | None = None
    envelope_base_md: float | None = None
    description: str | None = None

    @field_validator("kind", mode="before")
    @classmethod
    def _normalize_kind(cls, value):
        if not isinstance(value, str):
            return value
        text = value.strip().lower().replace("-", "_").replace(" ", "_")
        return {"zone": "zonation", "zones": "zonation", "zonation_dataset": "zonation"}.get(text, text)

    @model_validator(mode="after")
    def _order_envelope(self):
        if None in (self.envelope_top_md, self.envelope_base_md):
            return self
        self.envelope_top_md, self.envelope_base_md = sorted((
            self.envelope_top_md,
            self.envelope_base_md,
        ))
        return self


class ActiveZonePatchInput(ActiveDatasetInput):
    name: str | None = None
    description: str | None = None


class ActiveZoneEditInput(ActiveDatasetInput):
    ops: list[dict[str, Any]]
    base_seq: int = 0
    actor: str = "agent"


class ActiveUndoZoneEditInput(ActiveDatasetInput):
    actor: str = "agent"
