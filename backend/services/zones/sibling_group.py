"""Validate a group of sibling zone slots tile an interval exactly."""
from typing import Optional
from .errors import (
    ValidationError, DUPLICATE_ORD, ZERO_THICKNESS_SLOT,
    GAP_BETWEEN_SLOTS, OVERLAP_BETWEEN_SLOTS, MIN_THICKNESS_M,
)

_EPS = 1e-6


def validate_sibling_group(
    sibling_slots: list, expected_top: float, expected_base: float,
    parent_slot_id: Optional[str] = None, context: str = "top-level",
) -> list:
    """Check siblings tile [expected_top, expected_base] with no gaps/overlaps."""
    errors: list[ValidationError] = []
    if not sibling_slots:
        return errors

    ords = [s["ord"] for s in sibling_slots]
    if len(ords) != len(set(ords)):
        errors.append(ValidationError(
            code=DUPLICATE_ORD, message=f"Duplicate ord in {context}",
            offending_slot_ids=[s["id"] for s in sibling_slots],
            parent_slot_id=parent_slot_id,
        ))

    srt = sorted(sibling_slots, key=lambda s: s["top_md"])

    for s in srt:
        if s["base_md"] - s["top_md"] < MIN_THICKNESS_M - _EPS:
            errors.append(ValidationError(
                code=ZERO_THICKNESS_SLOT,
                message=f"Slot {s['id']} zero/negative thickness",
                offending_slot_ids=[s["id"]], parent_slot_id=parent_slot_id,
            ))

    first, last = srt[0], srt[-1]
    if abs(first["top_md"] - expected_top) > _EPS:
        errors.append(ValidationError(
            code=GAP_BETWEEN_SLOTS,
            message=f"First slot top {first['top_md']} != {expected_top}",
            offending_slot_ids=[first["id"]], offending_boundary=first["top_md"],
            parent_slot_id=parent_slot_id,
        ))
    if abs(last["base_md"] - expected_base) > _EPS:
        errors.append(ValidationError(
            code=GAP_BETWEEN_SLOTS,
            message=f"Last slot base {last['base_md']} != {expected_base}",
            offending_slot_ids=[last["id"]], offending_boundary=last["base_md"],
            parent_slot_id=parent_slot_id,
        ))

    for i in range(len(srt) - 1):
        a, b = srt[i], srt[i + 1]
        diff = b["top_md"] - a["base_md"]
        if diff > _EPS:
            errors.append(ValidationError(
                code=GAP_BETWEEN_SLOTS,
                message=f"Gap at {a['base_md']}",
                offending_slot_ids=[a["id"], b["id"]],
                offending_boundary=a["base_md"], parent_slot_id=parent_slot_id,
            ))
        elif diff < -_EPS:
            errors.append(ValidationError(
                code=OVERLAP_BETWEEN_SLOTS,
                message=f"Overlap at {a['base_md']}",
                offending_slot_ids=[a["id"], b["id"]],
                offending_boundary=a["base_md"], parent_slot_id=parent_slot_id,
            ))
    return errors
