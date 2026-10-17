"""Core data types for the anchor review package."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Optional

AnchorSource = Literal["dtw", "manual", "auto"]
SuggestionSource = Literal["numeric", "vlm"]
SuggestionAction = Literal["move", "add", "remove"]


@dataclass(frozen=True)
class Anchor:
    id: str
    depth_ref: float
    depth_target: float
    source: AnchorSource = "dtw"
    locked: bool = False


@dataclass(frozen=True)
class Window:
    top: float
    bottom: float

    def __post_init__(self) -> None:
        if self.bottom <= self.top:
            raise ValueError("Window bottom must be greater than top")


@dataclass
class Suggestion:
    action: SuggestionAction
    depth_ref: float
    depth_target: float
    score_before: float
    score_after: float
    confidence: float
    rationale: str
    source: SuggestionSource = "numeric"
    anchor_id: Optional[str] = None

    def improvement(self) -> float:
        return self.score_after - self.score_before
