"""Zone rename and recolor operations."""
from .ops_helpers import ZoneOpError, find_slot, ts


def op_rename(slots: list, op: dict, dataset_id: str, op_idx: int) -> list:
    """Set zone_name on a slot. zone_name=None is valid (unnamed)."""
    slot = find_slot(slots, op.get("slot_id"), op_idx, "rename")
    slot["zone_name"] = op.get("zone_name")
    slot["updated_at"] = ts()
    return slots


def op_recolor(slots: list, op: dict, dataset_id: str, op_idx: int) -> list:
    """Set color on a slot."""
    slot = find_slot(slots, op.get("slot_id"), op_idx, "recolor")
    slot["color"] = op.get("color")
    slot["updated_at"] = ts()
    return slots
