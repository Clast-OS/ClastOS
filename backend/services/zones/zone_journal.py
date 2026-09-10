"""Zone journal read and undo operations."""
import json
from .ops_helpers import new_id, ts, ZoneOpError
from .zone_crud import get_dataset, _INS_SLOT

# Re-export helpers so callers can import from one place
__all__ = ["get_journal", "undo_last"]


def _as_dict(conn, row) -> dict:
    return dict(zip([d[0] for d in conn.description], row))


def get_journal(conn, dataset_id: str, limit: int = 50, offset: int = 0) -> list:
    """Return journal entries newest-first."""
    rows = conn.execute(
        "SELECT id, dataset_id, seq, op, before_json, after_json, actor, created_at FROM zone_edit_journal WHERE dataset_id=?"
        " ORDER BY seq DESC LIMIT ? OFFSET ?",
        [dataset_id, limit, offset],
    ).fetchall()
    cols = [d[0] for d in conn.description]
    return [dict(zip(cols, r)) for r in rows]


def undo_last(conn, dataset_id: str, actor=None) -> dict:
    """Pop last journal entry and restore before_json slots."""
    row = conn.execute(
        "SELECT id, dataset_id, seq, op, before_json, after_json, actor, created_at FROM zone_edit_journal WHERE dataset_id=? ORDER BY seq DESC LIMIT 1",
        [dataset_id],
    ).fetchone()
    if row is None:
        raise ZoneOpError("No journal entries to undo")
    entry = _as_dict(conn, row)
    before_slots = json.loads(entry["before_json"])
    conn.execute("DELETE FROM zone_slots WHERE dataset_id=?", [dataset_id])
    now = ts()
    for s in before_slots:
        conn.execute(_INS_SLOT, [
            s["id"], s["dataset_id"], s.get("parent_slot_id"), s["ord"],
            s["top_md"], s["base_md"], s.get("zone_name"), s.get("color"),
            s.get("notes"), s.get("created_at", now), s.get("updated_at", now),
        ])
    conn.execute("DELETE FROM zone_edit_journal WHERE id=?", [entry["id"]])
    return get_dataset(conn, dataset_id)
