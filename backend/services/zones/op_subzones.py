"""Subzone creation, collapse, and bulk-split operations."""
from .ops_helpers import ZoneOpError, find_slot, renumber, new_slot, ts

_EPS = 1e-6


def op_create_subzones(slots: list, op: dict, dataset_id: str, op_idx: int) -> list:
    """Replace children of parent_slot_id with a new partition.

    op: {type, parent_slot_id, boundaries: [md1, ...], names: [...optional]}
    boundaries define the split points between subzones.
    """
    parent = find_slot(slots, op.get("parent_slot_id"), op_idx, "create_subzones")
    # Parent must be top-level (no grandchild nesting)
    if parent.get("parent_slot_id") is not None:
        raise ZoneOpError("Cannot create subzones of a subzone", op_idx, "create_subzones")

    boundaries = sorted(op.get("boundaries", []))
    names = op.get("names", [])

    edges = [parent["top_md"]] + boundaries + [parent["base_md"]]
    for i in range(len(edges) - 1):
        if edges[i + 1] - edges[i] < _EPS:
            raise ZoneOpError(
                f"Subzone boundary {edges[i+1]} creates zero-thickness slot",
                op_idx, "create_subzones",
            )

    # Remove existing children
    result = [s for s in slots if s.get("parent_slot_id") != parent["id"]]

    for i in range(len(edges) - 1):
        child = new_slot(dataset_id, parent["id"], i, edges[i], edges[i + 1])
        if i < len(names):
            child["zone_name"] = names[i]
        result.append(child)

    return result


def op_collapse_subzones(slots: list, op: dict, dataset_id: str, op_idx: int) -> list:
    """Remove all subzones of a parent slot."""
    find_slot(slots, op.get("parent_slot_id"), op_idx, "collapse_subzones")
    return [s for s in slots if s.get("parent_slot_id") != op["parent_slot_id"]]


def op_bulk_split_equal(slots: list, op: dict, dataset_id: str, op_idx: int) -> list:
    """Split slot into n equal subzones.

    op: {type, slot_id, n}
    """
    n = op.get("n", 0)
    if n < 2:
        raise ZoneOpError("bulk_split_equal requires n >= 2", op_idx, "bulk_split_equal")
    slot = find_slot(slots, op.get("slot_id"), op_idx, "bulk_split_equal")
    if slot.get("parent_slot_id") is not None:
        raise ZoneOpError("Cannot bulk split a subzone", op_idx, "bulk_split_equal")

    thickness = slot["base_md"] - slot["top_md"]
    step = thickness / n

    # Remove existing children
    result = [s for s in slots if s.get("parent_slot_id") != slot["id"]]

    for i in range(n):
        top = slot["top_md"] + i * step
        base = slot["top_md"] + (i + 1) * step
        child = new_slot(dataset_id, slot["id"], i, top, base)
        result.append(child)

    return result
