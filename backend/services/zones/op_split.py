"""Zone split operation."""
from .ops_helpers import ZoneOpError, find_slot, siblings, renumber, new_slot, ts

_EPS = 1e-6


def op_split(slots: list, op: dict, dataset_id: str, op_idx: int) -> list:
    """Split slot op['slot_id'] at op['split_md'].

    The split point must be interior (not at top_md or base_md).
    The slot must have no children.
    """
    slot_id = op.get("slot_id")
    split_md = op.get("split_md")
    slot = find_slot(slots, slot_id, op_idx, "split")

    # Validate split point is interior
    if split_md <= slot["top_md"] + _EPS or split_md >= slot["base_md"] - _EPS:
        raise ZoneOpError(
            f"split_md {split_md} is not interior to slot [{slot['top_md']}, {slot['base_md']}]",
            op_idx, "split",
        )

    # Slot must have no children
    children = [s for s in slots if s.get("parent_slot_id") == slot_id]
    if children:
        raise ZoneOpError(
            f"Cannot split slot {slot_id!r} — it has subzones",
            op_idx, "split",
        )

    parent_id = slot.get("parent_slot_id")

    upper = new_slot(dataset_id, parent_id, 0, slot["top_md"], split_md)
    upper["zone_name"] = slot.get("zone_name")
    upper["color"] = slot.get("color")

    lower = new_slot(dataset_id, parent_id, 0, split_md, slot["base_md"])
    lower["zone_name"] = slot.get("zone_name")
    lower["color"] = slot.get("color")

    # Replace old slot with two new ones
    result = [s for s in slots if s["id"] != slot_id] + [upper, lower]

    # Renumber siblings
    sibs = [s for s in result if s.get("parent_slot_id") == parent_id]
    renumber(sibs)

    return result
