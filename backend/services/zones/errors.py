"""Zone validation error types."""
from dataclasses import dataclass, field
from typing import Optional

MIN_THICKNESS_M = 0.001

# Error codes
ENVELOPE_INVERTED = "ENVELOPE_INVERTED"
ZERO_THICKNESS_SLOT = "ZERO_THICKNESS_SLOT"
GAP_BETWEEN_SLOTS = "GAP_BETWEEN_SLOTS"
OVERLAP_BETWEEN_SLOTS = "OVERLAP_BETWEEN_SLOTS"
SUBZONE_OUT_OF_PARENT = "SUBZONE_OUT_OF_PARENT"
DUPLICATE_ORD = "DUPLICATE_ORD"
EMPTY_DATASET = "EMPTY_DATASET"
NESTED_TOO_DEEP = "NESTED_TOO_DEEP"


@dataclass
class ValidationError:
    code: str
    message: str
    offending_slot_ids: list = field(default_factory=list)
    offending_boundary: Optional[float] = None
    parent_slot_id: Optional[str] = None
