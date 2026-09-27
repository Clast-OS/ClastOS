"""Vocabularies the Inventory tab offers as pickers.

Two lists, deliberately separate:

``archive`` — measurements this project's inventory actually resolved, with the
well count for each. Offered first, because picking from what is present is
the common case and it makes the archive's real vocabulary visible.

``curated`` — every ClastOS measurement code. Offered as the fallback so a user
can still ask for something the archive has not been shown to carry yet; such
a request lands in the plan's exceptions with a plain-English reason rather
than silently matching nothing.

Nothing here is a hardcoded product list. Both come from the same PWLS-backed
tables the resolver uses, so the picker cannot drift from the vocabulary.
"""
from __future__ import annotations

from typing import Any

from services.log_families import list_log_families
from services.measurement_matrix import build_measurement_matrix

from .models import EVIDENCE_TOPICS

ACTIONS = [
    {"value": "report", "label": "Report only", "writes": False,
     "hint": "Tell me what is available. Nothing is written to the project."},
    {"value": "stage", "label": "Stage evidence", "writes": True,
     "hint": "Record document evidence for review. No curves are written."},
    {"value": "load", "label": "Prepare a load", "writes": True,
     "hint": "Select the files and curves. Each still needs an explicit commit."},
]

MATCH_MODES = [
    {"value": "all", "label": "Require all of them",
     "hint": "A well counts as a match only when it carries every item."},
    {"value": "any", "label": "Any of them",
     "hint": "A well matches when it carries at least one item."},
]

ASSET_KINDS = [
    {"value": "digital_log", "label": "Digital logs (LAS / DLIS / LIS)"},
    {"value": "document", "label": "Documents (PDF / DOCX / TXT)"},
    {"value": "tabular", "label": "Tabular data (CSV / XLSX)"},
]


def vocabulary(conn, *, source_id: str | None = None) -> dict[str, Any]:
    return {
        "actions": ACTIONS,
        "match_modes": MATCH_MODES,
        "asset_kinds": ASSET_KINDS,
        "log_families": list_log_families(),
        "evidence_topics": [
            {"value": key, "label": value} for key, value in sorted(EVIDENCE_TOPICS.items())
        ],
        "archive_measurements": archive_measurements(conn, source_id=source_id),
        "curated_measurements": curated_measurements(conn),
    }


def archive_measurements(conn, *, source_id: str | None = None) -> list[dict[str, Any]]:
    """Measurements the inventory resolved, most widely held first."""
    matrix = build_measurement_matrix(conn, source_id=source_id)
    counts: dict[str, int] = {}
    labels: dict[str, str] = {}
    for well in matrix.get("wells", []):
        for entry in well.get("measurements", []):
            code = entry["measurement_code"]
            counts[code] = counts.get(code, 0) + 1
            labels.setdefault(code, entry.get("pwls_name") or code)
    return [
        {"code": code, "label": labels.get(code, code), "wells": count}
        for code, count in sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    ]


def curated_measurements(conn) -> list[dict[str, Any]]:
    # measurement_pwls_map is keyed by internal_code and has no is_active
    # column; a code is present or it is not.
    rows = conn.execute(
        "SELECT internal_code, COALESCE(pwls_name, internal_code) "
        "FROM measurement_pwls_map "
        "WHERE internal_code IS NOT NULL "
        "ORDER BY internal_code"
    ).fetchall()
    return [{"code": row[0], "label": row[1], "wells": None} for row in rows]
