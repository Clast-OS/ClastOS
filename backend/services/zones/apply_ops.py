"""Apply a sequence of zone ops with optimistic concurrency and validation."""
from .db_loader import load_dataset_slots
from .validation import validate_partition
from .ops_persist import persist_ops
from .ops_helpers import ZoneOpError
from .op_split import op_split
from .op_merge import op_merge
from .op_resize import op_resize_boundary
from .op_name import op_rename, op_recolor
from .op_subzones import op_create_subzones, op_collapse_subzones, op_bulk_split_equal

_DISPATCH = {
    "split": op_split,
    "merge": op_merge,
    "resize_boundary": op_resize_boundary,
    "rename": op_rename,
    "recolor": op_recolor,
    "create_subzones": op_create_subzones,
    "collapse_subzones": op_collapse_subzones,
    "bulk_split_equal": op_bulk_split_equal,
}


def apply_ops(conn, dataset_id: str, ops: list, base_seq: int, actor=None) -> dict:
    """Load dataset slots, apply ops, validate, persist.

    Raises ZoneOpError on op failure or validation failure.
    Raises ValueError with 409-style info on concurrency conflict.
    Returns {dataset_id, new_seq, slot_count, slots}.
    """
    # Load current state
    env_top, env_base, slots = load_dataset_slots(conn, dataset_id)

    # Optimistic concurrency check
    row = conn.execute(
        "SELECT COALESCE(MAX(seq), 0) FROM zone_edit_journal WHERE dataset_id = ?",
        [dataset_id],
    ).fetchone()
    head_seq = row[0] if row else 0
    if head_seq != base_seq:
        raise ValueError(
            f"Concurrency conflict: base_seq={base_seq}, current_seq={head_seq}"
        )

    before_slots = [dict(s) for s in slots]
    op_type_summary = ",".join((op.get("type") or op.get("op") or "?") for op in ops)

    for i, op in enumerate(ops):
        op_type = op.get("type") or op.get("op")
        fn = _DISPATCH.get(op_type)
        if fn is None:
            raise ZoneOpError(f"Unknown op type {op_type!r}", i, op_type)
        slots = fn(slots, op, dataset_id, i)

    # Validate resulting partition
    errors = validate_partition(env_top, env_base, slots)
    if errors:
        msgs = "; ".join(e.message for e in errors)
        raise ZoneOpError(f"Validation failed after ops: {msgs}")

    new_seq = persist_ops(conn, dataset_id, before_slots, slots, op_type_summary, actor)
    return {
        "dataset_id": dataset_id,
        "new_seq": new_seq,
        "slot_count": len(slots),
        "slots": slots,
    }
