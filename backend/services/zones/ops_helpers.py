"""Shared helpers for zone mutation operations."""
import uuid
import datetime

_EPS = 1e-6


class ZoneOpError(Exception):
    """Raised when a zone operation fails due to invalid arguments."""

    def __init__(self, msg: str, op_index: int = 0, op_type: str = ""):
        super().__init__(msg)
        self.op_index = op_index
        self.op_type = op_type


def new_id() -> str:
    """Return a fresh UUID string."""
    return str(uuid.uuid4())


def ts() -> str:
    """Return current UTC time as ISO string."""
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def find_slot(slots: list, slot_id: str, op_idx: int = 0, op_type: str = "") -> dict:
    """Find a slot by id; raises ZoneOpError if not found."""
    for s in slots:
        if s["id"] == slot_id:
            return s
    raise ZoneOpError(f"Slot {slot_id!r} not found", op_idx, op_type)


def siblings(slots: list, parent_id) -> list:
    """Return slots sharing parent_id, sorted by top_md."""
    return sorted(
        [s for s in slots if s.get("parent_slot_id") == parent_id],
        key=lambda s: s["top_md"],
    )


def renumber(slots_sublist: list) -> None:
    """Reset ord values 0..N-1 in place (sorted by top_md)."""
    ordered = sorted(slots_sublist, key=lambda s: s["top_md"])
    for i, s in enumerate(ordered):
        s["ord"] = i


def new_slot(
    dataset_id: str,
    parent_id,
    ord_: int,
    top_md: float,
    base_md: float,
) -> dict:
    """Create a new slot dict with defaults."""
    now = ts()
    return {
        "id": new_id(),
        "dataset_id": dataset_id,
        "parent_slot_id": parent_id,
        "ord": ord_,
        "top_md": top_md,
        "base_md": base_md,
        "zone_name": None,
        "color": None,
        "notes": None,
        "created_at": now,
        "updated_at": now,
    }
