"""CRUD operations for zone datasets (create/list/get/patch/delete)."""
from .ops_helpers import new_id, ts
from .db_loader import load_dataset_slots

_INS_SLOT = (
    "INSERT INTO zone_slots (id,dataset_id,parent_slot_id,ord,top_md,base_md,"
    "zone_name,color,notes,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
)


def _as_dict(conn, row) -> dict:
    return dict(zip([d[0] for d in conn.description], row))


def create_dataset(conn, well_id, name, kind, env_top, env_base, description=None):
    """Create dataset + initial unnamed slot covering the envelope."""
    did, now = new_id(), ts()
    conn.execute("BEGIN")
    try:
        conn.execute(
            "INSERT INTO zone_datasets (id,well_id,name,kind,envelope_top_md,"
            "envelope_base_md,description,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
            [did, well_id, name, kind, env_top, env_base, description, now, now],
        )
        conn.execute(_INS_SLOT, [new_id(), did, None, 0, env_top, env_base,
                                  None, None, None, now, now])
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return get_dataset(conn, did)


def list_datasets(conn, well_id: str) -> list:
    """Return all datasets for a well."""
    rows = conn.execute(
        "SELECT id, well_id, name, kind, envelope_top_md, envelope_base_md, description, color_palette, created_at, updated_at FROM zone_datasets WHERE well_id=? ORDER BY created_at", [well_id]
    ).fetchall()
    cols = [d[0] for d in conn.description]
    return [dict(zip(cols, r)) for r in rows]


def get_dataset(conn, dataset_id: str) -> dict:
    """Return dataset + all slots."""
    row = conn.execute("SELECT id, well_id, name, kind, envelope_top_md, envelope_base_md, description, color_palette, created_at, updated_at FROM zone_datasets WHERE id=?", [dataset_id]).fetchone()
    if row is None:
        raise KeyError(f"Dataset {dataset_id!r} not found")
    ds = _as_dict(conn, row)
    seq_row = conn.execute(
        "SELECT COALESCE(MAX(seq), 0) FROM zone_edit_journal WHERE dataset_id=?",
        [dataset_id],
    ).fetchone()
    ds["seq"] = seq_row[0] if seq_row else 0
    _, _, slots = load_dataset_slots(conn, dataset_id)
    ds["slots"] = slots
    return ds


def patch_dataset(conn, dataset_id: str, **kwargs) -> dict:
    """Update name/kind/description/color_palette fields."""
    updates = {k: v for k, v in kwargs.items()
               if k in {"name", "kind", "description", "color_palette"} and v is not None}
    if not updates:
        return get_dataset(conn, dataset_id)
    set_clause = ", ".join(f"{k}=?" for k in updates)
    conn.execute("BEGIN")
    try:
        conn.execute(
            f"UPDATE zone_datasets SET {set_clause}, updated_at=? WHERE id=?",
            list(updates.values()) + [ts(), dataset_id],
        )
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
    return get_dataset(conn, dataset_id)


def delete_dataset(conn, dataset_id: str) -> None:
    """Delete dataset, slots, and journal entries."""
    conn.execute("BEGIN")
    try:
        conn.execute("DELETE FROM zone_slots WHERE dataset_id=?", [dataset_id])
        conn.execute("DELETE FROM zone_edit_journal WHERE dataset_id=?", [dataset_id])
        conn.execute("DELETE FROM zone_datasets WHERE id=?", [dataset_id])
        conn.execute("COMMIT")
    except Exception:
        conn.execute("ROLLBACK")
        raise
