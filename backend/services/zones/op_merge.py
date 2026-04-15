"""Zone merge operation."""
from .ops_helpers import ZoneOpError, find_slot, siblings, renumber, ts

_EPS = 1e-6


def op_merge(slots: list, op: dict, dataset_id: str, op_idx: int) -> list:
    """Merge slot_ids (≥2 siblings) into the first slot.

    None of the non-first slots may have subzones.
    Extends first slot's base_md to last slot's base_md.
    """
    slot_ids = op.get("slot_ids", [])
    if len(slot_ids) < 2:
        raise ZoneOpError("merge requires at least 2 slot_ids", op_idx, "merge")

    merge_slots = [find_slot(slots, sid, op_idx, "merge") for sid in slot_ids]

    # All must share the same parent
    parents = {s.get("parent_slot_id") for s in merge_slots}
    if len(parents) != 1:
        raise ZoneOpError("All merged slots must be siblings", op_idx, "merge")

    parent_id = next(iter(parents))

    # Sort by top_md
    merge_slots.sort(key=lambda s: s["top_md"])

    merge_ids = {s["id"] for s in merge_slots}

    # Non-first slots must have no subzones
    for s in merge_slots[1:]:
        children = [x for x in slots if x.get("parent_slot_id") == s["id"]]
        if children:
            raise ZoneOpError(
                f"Cannot merge slot {s['id']!r} — it has subzones",
                op_idx, "merge",
            )

    # Extend first slot
    first = merge_slots[0]
    first["base_md"] = merge_slots[-1]["base_md"]
    first["updated_at"] = ts()

    # Remove the other slots
    result = [s for s in slots if s["id"] not in merge_ids or s["id"] == first["id"]]

    # Renumber siblings
    sibs = [s for s in result if s.get("parent_slot_id") == parent_id]
    renumber(sibs)

    return result
