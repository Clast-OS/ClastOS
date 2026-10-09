"""Duplicate-curve consolidation: one active version per mnemonic per well.

Rule: within a well, curves sharing UPPER(curve_name) are versions of the
same mnemonic. Only the latest stays active in the project browser; every
older version moves to trash (is_active = FALSE, restorable, purged via
Empty Trash). Permanent deletion is intentionally left to the trash purge —
never done silently here.

Explicit-use only: this is NOT wired into migration or the LAS/DLIS commit
path. Duplicates stay visible so the crossplot/histogram ambiguity UX can
surface candidates with a user choice (Product Bible D-025); consolidation
happens only when the user (or an explicit caller) invokes it.
"""
from __future__ import annotations

from typing import Any


def dedupe_duplicate_curves(conn: Any, well_id: str | None = None) -> dict[str, Any]:
    """Trash superseded same-name curves. Returns trashed/group counts."""
    params: list[Any] = []
    well_filter = ""
    if well_id is not None:
        well_filter = "AND well_id = ?"
        params.append(well_id)
    groups = conn.execute(
        "SELECT well_id, UPPER(curve_name) AS name, COUNT(*) AS total"
        " FROM curves WHERE is_active = TRUE"
        f" {well_filter}"
        " GROUP BY well_id, UPPER(curve_name) HAVING COUNT(*) > 1",
        params,
    ).fetchall()
    trashed = 0
    for group_well_id, name, _total in groups:
        rows = conn.execute(
            "SELECT curve_id FROM curves"
            " WHERE is_active = TRUE AND well_id = ? AND UPPER(curve_name) = ?"
            " ORDER BY COALESCE(version_number, 1) DESC, date_loaded DESC NULLS LAST, curve_id DESC",
            [group_well_id, name],
        ).fetchall()
        for (curve_id,) in rows[1:]:
            conn.execute("UPDATE curves SET is_active = FALSE WHERE curve_id = ?", [curve_id])
            trashed += 1
    return {"trashed": trashed, "groups": len(groups)}
