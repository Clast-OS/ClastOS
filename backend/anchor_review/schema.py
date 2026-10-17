"""Pydantic schemas for VLM structured output (categorical only)."""

from __future__ import annotations

from typing import List, Literal, Optional

from pydantic import BaseModel, Field, ValidationError


class VLMEdit(BaseModel):
    action: Literal["move", "add", "remove"]
    anchor: Optional[str] = None  # anchor id or None
    direction: Optional[Literal["up", "down"]] = None
    magnitude: Optional[Literal["small", "medium", "large"]] = None
    near_feature: Optional[str] = None
    reason: str = ""
    confidence: Literal["low", "medium", "high"] = "low"


class VLMResponse(BaseModel):
    window_verdict: Literal["good", "minor_issues", "major_issues", "unsure"] = "unsure"
    edits: List[VLMEdit] = Field(default_factory=list)


def parse_vlm_response(raw: dict) -> VLMResponse:
    return VLMResponse.model_validate(raw)


def safe_parse(raw) -> Optional[VLMResponse]:
    try:
        if isinstance(raw, str):
            import json

            raw = json.loads(raw)
        return VLMResponse.model_validate(raw)
    except (ValidationError, ValueError, TypeError):
        return None
