import json
import uuid
from pathlib import Path

import duckdb

from database.audit import log_action

SETTINGS_PATH = Path(__file__).resolve().parent.parent / "config" / "settings.json"


def _load_retention_hours() -> int:
    if SETTINGS_PATH.exists():
        with open(SETTINGS_PATH) as f:
            return json.load(f).get("janitor", {}).get("test_data_retention_hours", 24)
    return 24


def _count_curve_data(conn: duckdb.DuckDBPyConnection, curve_ids: list[str]) -> int:
    if not curve_ids:
        return 0
    placeholders = ", ".join("?" for _ in curve_ids)
    row = conn.execute(
        f"SELECT COUNT(*) FROM curve_data WHERE curve_id IN ({placeholders})",
        curve_ids,
    ).fetchone()
    return row[0] if row else 0


async def cleanup_expired(conn: duckdb.DuckDBPyConnection) -> dict[str, int]:
    retention_hours = _load_retention_hours()
    deleted: dict[str, int] = {"curve_data": 0, "curves": 0, "datasets": 0}
    run_id = f"janitor-{uuid.uuid4().hex[:12]}"

    trash_ids = [r[0] for r in conn.execute(
        "SELECT curve_id FROM curves WHERE lifecycle_stage = 'trash'"
    ).fetchall()]
    test_ids = [r[0] for r in conn.execute(f"""
        SELECT curve_id FROM curves WHERE lifecycle_stage = 'test'
        AND created_at < CURRENT_TIMESTAMP - INTERVAL {int(retention_hours)} HOURS
    """).fetchall()]

    flat_ids = trash_ids + test_ids
    if not flat_ids:
        return deleted

    deleted["curve_data"] = _count_curve_data(conn, flat_ids)
    c_in = ", ".join("?" for _ in flat_ids)
    conn.execute(f"DELETE FROM curve_data WHERE curve_id IN ({c_in})", flat_ids)

    deleted["curves"] = len(flat_ids)
    conn.execute(f"DELETE FROM curves WHERE curve_id IN ({c_in})", flat_ids)

    orphan = [r[0] for r in conn.execute("""
        SELECT d.dataset_id FROM datasets d
        WHERE d.lifecycle_stage IN ('trash', 'test')
        AND NOT EXISTS (SELECT 1 FROM curves c WHERE c.dataset_id = d.dataset_id)
    """).fetchall()]
    if orphan:
        d_in = ", ".join("?" for _ in orphan)
        conn.execute(f"DELETE FROM datasets WHERE dataset_id IN ({d_in})", orphan)
        deleted["datasets"] = len(orphan)

    log_action(
        conn, user_id="SYSTEM", action_type="JANITOR_CLEANUP",
        object_type="janitor_cleanup", object_id=run_id,
        object_name="Scheduled Cleanup",
        description=(
            f"Removed {deleted['curve_data']} curve_data rows, "
            f"{deleted['curves']} curves, {deleted['datasets']} datasets"
        ),
        parameters=json.dumps({
            "retention_hours": retention_hours,
            "trash_curves": len(trash_ids),
            "expired_test_curves": len(test_ids),
        }),
    )
    return deleted