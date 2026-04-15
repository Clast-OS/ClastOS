"""Load zone datasets and slots from DuckDB."""
from .validation import validate_partition
from .errors import ValidationError


def load_dataset_slots(conn, dataset_id: str) -> tuple:
    """Return (env_top, env_base, slots_as_list_of_dicts)."""
    row = conn.execute(
        "SELECT envelope_top_md, envelope_base_md FROM zone_datasets WHERE id = ?",
        [dataset_id],
    ).fetchone()
    if row is None:
        raise KeyError(f"Dataset {dataset_id!r} not found")
    env_top, env_base = row[0], row[1]

    rows = conn.execute(
        """
        SELECT id, dataset_id, parent_slot_id, ord, top_md, base_md,
               zone_name, color, notes, created_at, updated_at
        FROM zone_slots
        WHERE dataset_id = ?
        ORDER BY ord
        """,
        [dataset_id],
    ).fetchall()

    cols = [
        "id", "dataset_id", "parent_slot_id", "ord",
        "top_md", "base_md", "zone_name", "color", "notes",
        "created_at", "updated_at",
    ]
    slots = [dict(zip(cols, r)) for r in rows]
    return env_top, env_base, slots


def validate_dataset_from_db(conn, dataset_id: str) -> list:
    """Load and validate a dataset from the DB.

    Returns a list of ValidationError objects.
    """
    env_top, env_base, slots = load_dataset_slots(conn, dataset_id)
    return validate_partition(env_top, env_base, slots)
