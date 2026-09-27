"""Compile an inventory intent into a concrete, auditable plan.

The compiler owns no SQL of its own. It reads the two deterministic builders
the rest of the product already trusts — ``build_measurement_matrix`` and
``build_well_inventory`` — so the number the user reads in the Inventory tab
and the number the agent acts on are the same call. Divergence between "what
the preview said" and "what got loaded" is therefore structurally impossible.

Nothing here writes. ``execute_intent`` in ``run.py`` is the only writer, and
it is reached exclusively through the approval gate.
"""
from __future__ import annotations

from typing import Any

from services.measurement_matrix import build_measurement_matrix
from services.well_inventory import build_well_inventory

from .axes import AxisResult, evidence_axis, family_axis, measurement_axis

DIGITAL_LOG_EXTS = ("las", "dlis", "lis")


def compile_intent(conn, spec, *, source_id: str | None = None) -> dict[str, Any]:
    """Resolve an intent against the persisted catalog. Pure: writes nothing."""
    matrix = build_measurement_matrix(conn, source_id=source_id)
    inventory = build_well_inventory(conn, source_id=source_id)
    matrix_index = {row["well"]: row for row in matrix.get("wells", [])}
    well_index = {row["well"]: row for row in inventory.get("wells", [])}

    wanted = set(spec.sources.extensions)
    excluded = set(spec.sources.exclude_extensions)
    well_filter = _well_filter(spec)

    blockers, notes = _blockers(spec, matrix_index, well_index)
    axes = [
        measurement_axis(spec, matrix_index, well_filter, wanted=wanted, excluded=excluded),
        family_axis(spec, well_index, well_filter),
        evidence_axis(conn, spec, source_id=source_id, well_filter=well_filter,
                      wanted=wanted, excluded=excluded),
    ]

    strict = spec.on_shortfall == "exclude"
    included = _union(*(axis.full if strict else axis.matched for axis in axes))
    in_scope = _union(*(axis.matched for axis in axes)) | set(matrix_index) | set(well_index)
    exceptions = _exceptions(spec, in_scope, included, matrix_index, well_index, axes, strict)

    detail = [row for axis in axes for row in axis.detail if row.get("well") in included]
    unmapped = [row for axis in axes for row in axis.unmapped if row.get("well") in included]
    files = set().union(*(axis.files for axis in axes))
    curves = sum(axis.curves for axis in axes)
    shortfalls = _shortfalls(axes, included)

    return {
        "status": "blocked" if blockers else "ready",
        "intent": {
            "id": spec.id, "name": spec.name, "action": spec.action,
            "on_shortfall": spec.on_shortfall,
        },
        "blockers": blockers,
        "notes": notes,
        "summary": _summary(spec, included, exceptions, axes, files, curves, shortfalls),
        "wells": [_well_row(well, matrix_index, well_index) for well in sorted(included)],
        "measurements": [row for row in detail if "measurement" in row],
        "log_families": [row for row in detail if "log_family" in row],
        "evidence": [row for row in detail if "topics" in row],
        "unresolved_mnemonics": unmapped,
        "shortfalls": shortfalls,
        "exceptions": exceptions,
    }


def _blockers(spec, matrix_index, well_index) -> tuple[list[str], list[str]]:
    """Blockers versus notes.

    The distinction matters more than it looks. Asking for "any of the
    resistivity family" and finding only deep resistivity is a *success*, not a
    failure — blocking there would make the intent layer refuse to do the job it
    exists for. A code is only worth blocking on when *nothing* the intent asks
    for is present, which is the signature of a typo rather than an absent
    measurement. Everything else is reported as a note.
    """
    blockers: list[str] = []
    notes: list[str] = []
    if not spec.sources.root:
        blockers.append("This intent has no archive folder set. Choose the folder that holds the data.")
    if not matrix_index and not well_index:
        blockers.append(
            "The inventory is empty for this project. Run reconnaissance over the archive folder first."
        )
    known = {entry["measurement_code"] for row in matrix_index.values()
             for entry in row.get("measurements", [])}
    unmapped = {item["mnemonic"] for row in matrix_index.values()
                for item in row.get("unmapped_mnemonics", [])}
    requested = spec.measurement_codes()
    absent = [code for code in requested if code not in known and code not in unmapped]
    if absent and len(absent) == len(requested):
        blockers.append(
            f"None of the requested measurements resolved in this archive: "
            f"{', '.join(absent)}. Check the spelling, or inventory the digital logs first."
        )
    elif absent:
        notes.append(
            f"Not in this archive, so these will not be selected: {', '.join(absent)}."
        )
    return blockers, notes


def _summary(spec, included, exceptions, axes, files, curves, shortfalls) -> dict[str, Any]:
    return {
        "action": spec.action,
        "on_shortfall": spec.on_shortfall,
        "wells_matched": len(included),
        "wells_with_shortfall": len(shortfalls),
        "wells_in_exceptions": len(exceptions),
        "measurements_matched": len({row["measurement"] for row in axes[0].detail
                                     if row.get("well") in included}),
        "log_families_matched": len({row["log_family"] for row in axes[1].detail
                                     if row.get("well") in included}),
        "evidence_candidates": len([row for row in axes[2].detail
                                    if row.get("well") in included]),
        "files_selected": len(files),
        "curves_selected": curves,
        "writes_to_project": spec.allows_write(),
    }


def _shortfalls(axes, included) -> list[dict[str, Any]]:
    """Wells kept in scope that did not deliver everything they were asked for.

    This is the ``partial_load`` contract in one place: the well still loads,
    but the user is told exactly which measurement or family is absent rather
    than discovering it later as a missing curve.
    """
    merged: dict[str, set[str]] = {}
    for axis in axes:
        for well, missing in axis.shortfalls.items():
            if well in included and missing:
                merged.setdefault(well, set()).update(missing)
    return [
        {"well": well, "missing": sorted(missing)}
        for well, missing in sorted(merged.items())
    ]


def _exceptions(spec, in_scope, included, matrix_index, well_index, axes, strict) -> list[dict[str, Any]]:
    """Every in-scope well left out, and exactly why. No silent drops."""
    known = {item["mnemonic"] for axis in axes for item in axis.unmapped}
    rows: list[dict[str, Any]] = []
    for well in sorted(in_scope - included):
        inventory = well_index.get(well, {})
        matrix = matrix_index.get(well, {})
        rows.append({
            "well": well,
            "reason": _reason(spec, well, matrix, inventory, strict),
            "available_measurements": inventory.get("measurements", {}).get("count", 0),
            "available_log_families": inventory.get("special_logs", []),
            "unmapped_mnemonics": sorted(known & {
                item["mnemonic"] for item in matrix.get("unmapped_mnemonics", [])
            }),
            "file_count": inventory.get("file_count", 0),
        })
    return rows


def _reason(spec, well, matrix, inventory, strict) -> str:
    if strict:
        missing = _missing_targets(spec, matrix, inventory)
        if missing:
            return f"Missing {', '.join(missing)}."
    available = inventory.get("measurements", {}).get("count", 0)
    if not available:
        return "No resolved measurements were found for this well."
    return "None of the requested measurements, log families, or document topics were found."


def _missing_targets(spec, matrix, inventory) -> list[str]:
    present = {entry["measurement_code"] for entry in matrix.get("measurements", [])}
    families = set(inventory.get("special_logs", []))
    missing: list[str] = []
    for target in spec.targets:
        for code in target.codes:
            if target.kind == "measurement" and code not in present:
                missing.append(code)
            elif target.kind == "log_family" and code not in families:
                missing.append(code)
    return sorted(set(missing))


def _well_row(well: str, matrix_index, well_index) -> dict[str, Any]:
    matrix = matrix_index.get(well, {})
    inventory = well_index.get(well, {})
    return {
        "well": well,
        "measurements": [entry["measurement_code"] for entry in matrix.get("measurements", [])],
        "measurement_count": matrix.get("measurement_count", 0),
        "unmapped_mnemonic_count": matrix.get("unmapped_mnemonic_count", 0),
        "source_formats": matrix.get("source_formats", {}),
        "contributing_files": matrix.get("contributing_files", 0),
        "special_logs": inventory.get("special_logs", []),
        "log_tools": inventory.get("log_tools", []),
        "has_core": inventory.get("has_core", False),
        "has_tops": inventory.get("has_tops", False),
        "depth": inventory.get("depth", {}),
    }


def _well_filter(spec) -> set[str]:
    if spec.scope.targets_all():
        return set()
    return {well.lower() for well in spec.scope.wells}


def _union(*groups) -> set[str]:
    merged: set[str] = set()
    for group in groups:
        merged |= set(group or ())
    return merged
