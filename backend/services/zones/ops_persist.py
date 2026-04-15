"""Persist zone operations atomically to DuckDB."""
import datetime
import json
from .ops_helpers import new_id, ts

JOURNAL_CAP = 200


def _snapshot_json(slots: list) -> str:
    def default(value):
        if isinstance(value, (datetime.date, datetime.datetime)):
            return value.isoformat()
        raise TypeError(f"Object of type {type(value).__name__} is not JSON serializable")
    return json.dumps(slots, default=default)


def persist_ops(
    conn,
    dataset_id: str,
    before_slots: list,
    after_slots: list,
    op_type: str,
    actor=None,
) -> int:
    """Persist a batch of ops atomically.

    - Prune journal if >= JOURNAL_CAP entries for dataset
    - DELETE existing slots for dataset, INSERT after_slots
    - INSERT journal entry with before/after JSON
    - Returns new seq number.
    """
    conn.execute("BEGIN")
    try:
        # Get current max seq
        row = conn.execute(
            "SELECT COALESCE(MAX(seq), 0) FROM zone_edit_journal WHERE dataset_id = ?",
            [dataset_id],
        ).fetchone()
        current_max = row[0] if row else 0

        # Prune if over cap
        count_row = conn.execute(
            "SELECT COUNT(*) FROM zone_edit_journal WHERE dataset_id = ?",
            [dataset_id],
        ).fetchone()
        count = count_row[0] if count_row else 0
        if count >= JOURNAL_CAP:
            min_row = conn.execute(
                "SELECT MIN(seq) FROM zone_edit_journal WHERE dataset_id = ?",
                [dataset_id],
            ).fetchone()
            conn.execute(
                "DELETE FROM zone_edit_journal WHERE dataset_id = ? AND seq = ?",
                [dataset_id, min_row[0]],
            )

        # Replace slots
        conn.execute("DELETE FROM zone_slots WHERE dataset_id = ?", [dataset_id])
        now = ts()
        for s in after_slots:
            conn.execute(
                """INSERT INTO zone_slots
                   (id, dataset_id, parent_slot_id, ord, top_md, base_md,
                    zone_name, color, notes, created_at, updated_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                [s["id"], s["dataset_id"], s.get("parent_slot_id"), s["ord"],
                 s["top_md"], s["base_md"], s.get("zone_name"), s.get("color"),
                 s.get("notes"), s.get("created_at", now), s.get("updated_at", now)],
            )

        new_seq = current_max + 1
        conn.execute(
            """INSERT INTO zone_edit_journal
               (id, dataset_id, seq, op, before_json, after_json, actor, created_at)
               VALUES (?,?,?,?,?,?,?,?)""",
            [new_id(), dataset_id, new_seq, op_type,
             _snapshot_json(before_slots), _snapshot_json(after_slots), actor, now],
        )
        conn.execute("COMMIT")
        return new_seq
    except Exception:
        conn.execute("ROLLBACK")
        raise
