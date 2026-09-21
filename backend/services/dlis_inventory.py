"""DLIS holdings inventory — scoping step before parse-load.

The agent lists DLIS holdings per well from vault filenames plus
caller-supplied hints, then parses chosen files with ``analyze_dlis``
(logical-file/frame selection) and loads them like LAS data. A DLIS-only
well is fully loadable — it is never an automatic exception.
"""

from __future__ import annotations

import os
from typing import Any

HOLDINGS_STATUS = "inventoried"

LOAD_DLIS_REASON = (
    "DLIS-only: load with analyze_dlis (pick logical file and frame), "
    "then resolve columns and commit."
)

POLICY = {
    "parses_dlis_bytes": False,
    "parse_attempted": False,
    "loader": "analyze_dlis",
    "agent_parse_tool": "analyze_dlis",
    "las_side": "load via analyze_las/commit_import",
    "dlis_only": "load via analyze_dlis — never an automatic exception",
}


def derive_well_hint(file_name: str) -> str:
    """Best-effort well hint from a vault file name (no byte reads)."""
    stem, _ = os.path.splitext(os.path.basename(file_name or ""))
    return stem.strip()


def _is_dlis_row(file_name: str, file_type: str) -> bool:
    name = (file_name or "").lower()
    return (file_type or "").lower() == "dlis" or name.endswith(".dlis") or name.endswith(".lis")


def _well_name(conn: Any, well_id: str | None) -> str | None:
    if not well_id:
        return None
    row = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
    return row[0] if row else None


def _las_sibling_exists(conn: Any, well_id: str | None, hint: str) -> bool:
    rows = conn.execute("SELECT well_id, file_name, file_type FROM vault_files").fetchall()
    hint_norm = (hint or "").strip().lower()
    for row_well_id, row_name, row_type in rows:
        if (row_type or "").lower() != "las":
            continue
        if well_id and row_well_id == well_id:
            return True
        if hint_norm and hint_norm in (row_name or "").lower():
            return True
    return False


def list_dlis_holdings(
    conn: Any,
    well_hints: dict[str, str] | None = None,
    family_hints: dict[str, list[str]] | None = None,
) -> dict[str, Any]:
    """List DLIS holdings per well without reading file bytes."""
    well_hints = well_hints or {}
    family_hints = family_hints or {}
    rows = conn.execute(
        "SELECT file_id, well_id, file_name, file_path, file_type,"
        " file_size_bytes, checksum_sha256, date_loaded"
        " FROM vault_files ORDER BY date_loaded DESC"
    ).fetchall()

    holdings: list[dict[str, Any]] = []
    for file_id, well_id, file_name, file_path, file_type, size, checksum, loaded in rows:
        if not _is_dlis_row(file_name, file_type):
            continue
        linked_name = _well_name(conn, well_id)
        if linked_name:
            well, source = linked_name, "linked"
        elif file_name in well_hints:
            well, source = well_hints[file_name], "user"
        else:
            well, source = derive_well_hint(file_name), "filename"
        holdings.append({
            "file_id": file_id,
            "file_name": file_name,
            "file_path": file_path,
            "file_size_bytes": size,
            "checksum_sha256": checksum,
            "well": well,
            "well_id": well_id,
            "well_hint_source": source,
            "families_declared": list(family_hints.get(file_name, [])),
            "status": HOLDINGS_STATUS,
            "parse_attempted": False,
        })

    wells: dict[str, dict[str, Any]] = {}
    for holding in holdings:
        key = holding["well_id"] or f"hint:{holding['well']}"
        entry = wells.setdefault(key, {
            "well": holding["well"],
            "well_id": holding["well_id"],
            "files": [],
            "dlis_only_families": [],
        })
        entry["files"].append(holding["file_name"])
        for family in holding["families_declared"]:
            if family not in entry["dlis_only_families"]:
                entry["dlis_only_families"].append(family)

    well_rows: list[dict[str, Any]] = []
    coverage: list[dict[str, Any]] = []
    exceptions: list[dict[str, Any]] = []
    for entry in wells.values():
        has_las = _las_sibling_exists(conn, entry["well_id"], entry["well"])
        if not entry["well"]:
            disposition, reason = "needs_attribution", (
                "Holding could not be attributed to a well from its filename; "
                "supply a well hint."
            )
            exceptions.append({
                "well": entry["well"],
                "reason": reason,
                "action": "needs user well attribution",
                "files": list(entry["files"]),
            })
        elif has_las:
            disposition, reason = "load_las_side", "LAS side present; load it via analyze_las/commit_import."
        else:
            disposition, reason = "load_dlis", LOAD_DLIS_REASON
        well_rows.append({**entry, "has_las_sibling": has_las, "disposition": disposition, "reason": reason})
        for family in entry["dlis_only_families"]:
            coverage.append({
                "well": entry["well"],
                "family": family,
                "source": "dlis_holdings",
                "confidence": "declared_not_measured",
                "status": "dlis_only",
            })

    well_rows.sort(key=lambda row: row["well"] or "")
    return {
        "holdings": holdings,
        "wells": well_rows,
        "coverage": coverage,
        "exceptions": exceptions,
        "policy": dict(POLICY),
    }
