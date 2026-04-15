"""Zone partition validation."""
from .errors import (
    ValidationError, ENVELOPE_INVERTED, EMPTY_DATASET,
    NESTED_TOO_DEEP, ZERO_THICKNESS_SLOT, MIN_THICKNESS_M,
)
from .sibling_group import validate_sibling_group

_EPS = 1e-6


def validate_partition(
    envelope_top_md: float,
    envelope_base_md: float,
    slots: list,
) -> list:
    """Validate that slots form a valid partition of the envelope.

    Returns a list of ValidationError objects (empty if valid).
    """
    errors: list[ValidationError] = []

    # Check envelope
    if envelope_base_md - envelope_top_md < MIN_THICKNESS_M - _EPS:
        errors.append(ValidationError(
            code=ENVELOPE_INVERTED,
            message=f"envelope_top_md {envelope_top_md} >= envelope_base_md {envelope_base_md}",
        ))
        return errors

    # Top-level slots
    top_level = [s for s in slots if s.get("parent_slot_id") is None]
    if not top_level:
        errors.append(ValidationError(
            code=EMPTY_DATASET,
            message="Dataset has no top-level slots",
        ))
        return errors

    # Check nested depth <= 1
    top_level_ids = {s["id"] for s in top_level}
    for s in slots:
        pid = s.get("parent_slot_id")
        if pid is not None and pid not in top_level_ids:
            errors.append(ValidationError(
                code=NESTED_TOO_DEEP,
                message=f"Slot {s['id']} nests deeper than one level",
                offending_slot_ids=[s["id"]],
                parent_slot_id=pid,
            ))

    # Check zero-thickness on all slots
    for s in slots:
        if s["base_md"] - s["top_md"] < MIN_THICKNESS_M - _EPS:
            errors.append(ValidationError(
                code=ZERO_THICKNESS_SLOT,
                message=f"Slot {s['id']} has zero or negative thickness",
                offending_slot_ids=[s["id"]],
            ))

    # Validate top-level partition
    errors.extend(validate_sibling_group(
        top_level, envelope_top_md, envelope_base_md,
        parent_slot_id=None, context="top-level",
    ))

    # Validate each parent's children
    parent_ids = {
        s["parent_slot_id"] for s in slots if s.get("parent_slot_id") is not None
    }
    for pid in parent_ids:
        parent = next((s for s in slots if s["id"] == pid), None)
        if parent is None:
            continue
        children = [s for s in slots if s.get("parent_slot_id") == pid]
        errors.extend(validate_sibling_group(
            children, parent["top_md"], parent["base_md"],
            parent_slot_id=pid, context=f"subzones of {pid}",
        ))

    return errors
