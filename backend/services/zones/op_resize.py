"""Zone resize boundary operation."""
from .ops_helpers import ZoneOpError, find_slot, ts

_EPS = 1e-6


def _trim_subzones(slots: list, parent_slot: dict) -> None:
    """Trim or remove subzones that fall outside the parent's new bounds."""
    new_top = parent_slot["top_md"]
    new_base = parent_slot["base_md"]
    to_remove = set()
    children = [s for s in slots if s.get("parent_slot_id") == parent_slot["id"]]
    for c in children:
        if c["base_md"] <= new_top + _EPS or c["top_md"] >= new_base - _EPS:
            to_remove.add(c["id"])
        else:
            if c["top_md"] < new_top:
                c["top_md"] = new_top
                c["updated_at"] = ts()
            if c["base_md"] > new_base:
                c["base_md"] = new_base
                c["updated_at"] = ts()
    for sid in to_remove:
        idx = next(i for i, s in enumerate(slots) if s["id"] == sid)
        slots.pop(idx)


def op_resize_boundary(slots: list, op: dict, dataset_id: str, op_idx: int) -> list:
    """Move the shared boundary between two adjacent siblings.

    op keys: top_slot_id, bottom_slot_id, new_md
    """
    top_slot = find_slot(slots, op.get("top_slot_id"), op_idx, "resize_boundary")
    bot_slot = find_slot(slots, op.get("bottom_slot_id"), op_idx, "resize_boundary")
    new_md = op.get("new_md")

    # Must be siblings
    if top_slot.get("parent_slot_id") != bot_slot.get("parent_slot_id"):
        raise ZoneOpError("Slots must be siblings", op_idx, "resize_boundary")

    # Must be adjacent
    if abs(top_slot["base_md"] - bot_slot["top_md"]) > _EPS:
        raise ZoneOpError(
            f"Slots are not adjacent: top.base={top_slot['base_md']}, bot.top={bot_slot['top_md']}",
            op_idx, "resize_boundary",
        )

    # Clamp check
    lo = top_slot["top_md"] + _EPS
    hi = bot_slot["base_md"] - _EPS
    if new_md <= lo or new_md >= hi:
        raise ZoneOpError(
            f"new_md {new_md} out of range ({lo}, {hi})",
            op_idx, "resize_boundary",
        )

    now = ts()
    top_slot["base_md"] = new_md
    top_slot["updated_at"] = now
    bot_slot["top_md"] = new_md
    bot_slot["updated_at"] = now

    # Trim subzones of affected slots
    _trim_subzones(slots, top_slot)
    _trim_subzones(slots, bot_slot)

    return slots
