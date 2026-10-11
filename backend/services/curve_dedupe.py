"""Duplicate-curve consolidation: one active version per mnemonic per dataset.

Rule: within a single dataset of a well, curves sharing UPPER(curve_name)
are versions of the same channel (e.g. a DLIS frame carrying the same
mnemonic twice). Only the latest stays active in the project browser; every
older version moves to trash (is_active = FALSE, restorable, purged via
Empty Trash). Permanent deletion is intentionally left to the trash purge —
never done silently here.

Same mnemonic in DIFFERENT datasets is legitimate (re-imports land in a new
dataset per commit; Raw vs processed runs coexist) and is NEVER touched:
those stay visible so the crossplot/histogram ambiguity UX can surface
candidates with a user choice (Product Bible D-025).

Wired only at the LAS/DLIS commit path, scoped to the just-written dataset.
Never runs on migration/project open: opening a database must not mutate
user data.
"""
from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger(__name__)


def dedupe_duplicate_curves(
    conn: Any,
    well_id: str | None = None,
    dataset_id: str | None = None,
    actor_user_id: str | None = None,
) -> dict[str, Any]:
    """Trash superseded same-name curves within each dataset.

    Keeps the latest per (well, dataset, mnemonic): highest version_number,
    then newest date_loaded, then fullest point_count, then stable curve_id
    order. Every trashed row is audit-logged when actor_user_id is given.
    Returns trashed/group counts.
    """
    params: list[Any] = []
    scope_filter = ""
    if well_id is not None:
        scope_filter += " AND well_id = ?"
        params.append(well_id)
    if dataset_id is not None:
        scope_filter += " AND dataset_id = ?"
        params.append(dataset_id)
    groups = conn.execute(
        "SELECT well_id, dataset_id, UPPER(curve_name) AS name, COUNT(*) AS total"
        " FROM curves WHERE is_active = TRUE"
        f" {scope_filter}"
        " GROUP BY well_id, dataset_id, UPPER(curve_name) HAVING COUNT(*) > 1",
        params,
    ).fetchall()
    trashed = 0
    for group_well_id, group_dataset_id, name, _total in groups:
        rows = conn.execute(
            "SELECT curve_id, curve_name FROM curves"
            " WHERE is_active = TRUE AND well_id = ? AND dataset_id = ? AND UPPER(curve_name) = ?"
            " ORDER BY COALESCE(version_number, 1) DESC, date_loaded DESC NULLS LAST,"
            " COALESCE(point_count, -1) DESC, curve_id DESC",
            [group_well_id, group_dataset_id, name],
        ).fetchall()
        for curve_id, curve_name in rows[1:]:
            conn.execute("UPDATE curves SET is_active = FALSE WHERE curve_id = ?", [curve_id])
            trashed += 1
            if actor_user_id is not None:
                try:
                    from database.audit import log_action

                    log_action(
                        conn,
                        user_id=actor_user_id,
                        action_type="delete",
                        object_type="curve",
                        object_id=curve_id,
                        object_name=curve_name,
                        description=(
                            f"Deactivated duplicate curve: {curve_name} "
                            f"(superseded version in the same dataset)"
                        ),
                    )
                except Exception as exc:
                    logger.warning("Could not audit duplicate-curve trash: %s", exc)
    return {"trashed": trashed, "groups": len(groups)}
