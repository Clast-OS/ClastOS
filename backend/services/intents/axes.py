"""Per-axis evaluation of an inventory intent.

Each axis answers one question about one evidence source and reports the same
thing: which wells matched, which matched *in full*, and what to show the user
so the answer is auditable. ``compile.py`` merges the axes; it does not know
how any of them is measured.

The distinction between ``matched`` and ``full`` is what makes
``on_shortfall`` mean something. A well that carries GR, NPHI and RHOB but no
resistivity has *matched* the request and has *not* satisfied it in full, so
``partial_load`` includes it with the gap listed, while ``exclude`` moves it to
exceptions with the gap named.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

from services.digital_log_inventory import resolve_well
from services.log_families import family_evidence

# Document-topic probes mirror services.document_probe._CANDIDATE_TERMS so an
# intent can only ask for evidence the prober can actually produce.
TOPIC_NEEDLES: dict[str, tuple[str, ...]] = {
    "formation_tops": ("formation top", "formation tops", "top depth", "base depth", " tops"),
    "core_data": ("core", "porosity", "permeability", "reservoir quality"),
    "facies": ("facies", "lithology", "lithofacies"),
    "pressure": ("pressure", "hpt", "cased-hole", "drawdown"),
}

DOCUMENT_LIMIT = 200


@dataclass
class AxisResult:
    matched: set[str] = field(default_factory=set)
    full: set[str] = field(default_factory=set)
    detail: list[dict[str, Any]] = field(default_factory=list)
    unmapped: list[dict[str, Any]] = field(default_factory=list)
    shortfalls: dict[str, set[str]] = field(default_factory=dict)
    files: set[str] = field(default_factory=set)
    curves: int = 0

    @property
    def hit_count(self) -> int:
        return len([row for row in self.detail if row.get("well_count")])

    def _note_target(self, well: str, target, hits: set[str]) -> None:
        """Record what a well was asked for and did not deliver."""
        missing = set(target.codes) - hits
        if target.match == "all" and missing:
            self.shortfalls.setdefault(well, set()).update(missing)

    @staticmethod
    def _fully_satisfied(per_target_hits: list[set[str]], targets) -> bool:
        """True only when every ``all`` target was delivered in full.

        Deliberately not ``all(per_target_hits)``: a non-empty set is truthy,
        so that would call a well carrying one of four requested curves fully
        satisfied.
        """
        if not per_target_hits:
            return False
        return all(
            hits == set(target.codes)
            for hits, target in zip(per_target_hits, targets)
        )


def measurement_axis(spec, matrix_index, well_filter, *, wanted, excluded) -> AxisResult:
    """Measurement codes a well actually carries, after format and depth filters."""
    result = AxisResult()
    targets = [target for target in spec.targets if target.kind == "measurement"]
    if not targets:
        return result

    for well, row in matrix_index.items():
        if not _well_allowed(well, well_filter):
            continue
        available = {}
        for entry in row.get("measurements", []):
            if not _formats_allowed(entry.get("formats", []), wanted, excluded):
                continue
            if not _depth_allowed(entry.get("depth", []), spec.constraints):
                continue
            available[entry["measurement_code"]] = entry
        if not available:
            continue

        per_target_hits = []
        for target in targets:
            hits = [code for code in target.codes if code in available]
            per_target_hits.append(set(hits))
            result._note_target(well, target, per_target_hits[-1])
            if not hits:
                continue
            result.matched.add(well)
            result.files |= {f"{well}::{code}" for code in hits}
            result.curves += sum(available[code].get("curves", 0) for code in hits)
            for code in hits:
                entry = available[code]
                result.detail.append(_measurement_row(well, code, entry, target.match))
        if result._fully_satisfied(per_target_hits, targets):
            result.full.add(well)
        result.unmapped.extend(_unmapped_rows(well, row, targets))
    return result


def family_axis(spec, well_index, well_filter) -> AxisResult:
    """Log families a well's channels and tools actually support."""
    result = AxisResult()
    targets = [target for target in spec.targets if target.kind == "log_family"]
    if not targets:
        return result

    for well, row in well_index.items():
        if not _well_allowed(well, well_filter):
            continue
        present = set(row.get("special_logs", []))
        if not present:
            continue
        per_target_hits = []
        for target in targets:
            hits = sorted(present & set(target.codes))
            per_target_hits.append(set(hits))
            result._note_target(well, target, per_target_hits[-1])
            if not hits:
                continue
            result.matched.add(well)
            for family in hits:
                result.detail.append({
                    "log_family": family,
                    "match": target.match,
                    "well": well,
                    "evidence": family_evidence(row.get("measurements", {}).get("list", []), family),
                    "tools": row.get("log_tools", []),
                    "files": row.get("file_count", 0),
                    "depth": row.get("depth", {}),
                })
        if result._fully_satisfied(per_target_hits, targets):
            result.full.add(well)
    return result


def evidence_axis(conn, spec, *, source_id, well_filter, wanted, excluded) -> AxisResult:
    """Document assets whose probe text matches a requested topic."""
    result = AxisResult()
    topics = spec.evidence_topics()
    if not topics:
        return result

    # Imported here, not at module scope: inventory_catalog pulls in
    # archive_intake, which imports inventory_catalog back. Lazy import keeps
    # services.intents importable from any entry order.
    from services.inventory_catalog import search_assets

    for asset in search_assets(conn, asset_kind="document", limit=DOCUMENT_LIMIT):
        if source_id and asset.get("source_id") != source_id:
            continue
        extension = str(asset.get("extension") or "").lower()
        if wanted and extension not in wanted:
            continue
        if extension in excluded:
            continue
        probe = asset.get("probe") or {}
        well = resolve_well(probe.get("well"), asset.get("path"))
        if not _well_allowed(well, well_filter):
            continue
        found = sorted(topic for topic in topics if _topic_hits(probe, asset.get("path"), topic))
        if not found:
            continue
        result.matched.add(well)
        result.full.add(well)
        result.files.add(asset["path"])
        result.detail.append({
            "path": asset["path"],
            "well": well,
            "topics": found,
            "probe_status": asset.get("probe_status"),
            "size_bytes": asset.get("size_bytes"),
            "staged": False,
        })
    return result


# --- helpers ----------------------------------------------------------------

def _measurement_row(well: str, code: str, entry: dict[str, Any], match: str) -> dict[str, Any]:
    return {
        "measurement": code,
        "match": match,
        "well": well,
        "pwls_name": entry.get("pwls_name"),
        "mnemonics": entry.get("mnemonics", []),
        "units_observed": entry.get("units_observed", []),
        "formats": entry.get("formats", []),
        "curves": entry.get("curves", 0),
        "files": entry.get("files", 0),
        "depth": entry.get("depth", []),
        "mapping_status": entry.get("mapping_status", []),
    }


def _unmapped_rows(well: str, row: dict[str, Any], targets) -> list[dict[str, Any]]:
    wanted = {code for target in targets for code in target.codes}
    seen = {item["mnemonic"] for item in row.get("unmapped_mnemonics", [])}
    return [
        {"well": well, "mnemonic": mnemonic}
        for mnemonic in sorted(wanted & seen)
    ]


def _topic_hits(probe: dict[str, Any], path: str | None, topic: str) -> bool:
    text = " ".join(
        str(probe.get(key) or "")
        for key in ("text", "ocr_text", "mentions", "document_kind", "well")
    )
    haystack = f"{path or ''} {text}".lower()
    return any(needle in haystack for needle in TOPIC_NEEDLES.get(topic, (topic,)))


def _well_allowed(well: str, well_filter: set[str]) -> bool:
    return not well_filter or str(well or "").strip().lower() in well_filter


def _formats_allowed(formats, wanted: set[str], excluded: set[str]) -> bool:
    present = {str(item).lower() for item in (formats or [])}
    if not present:
        return not wanted and not excluded
    if excluded and present & excluded:
        return False
    return not wanted or bool(present & wanted)


def _depth_allowed(spans, constraints) -> bool:
    if constraints.depth_from is None and constraints.depth_to is None:
        return True
    for span in spans or []:
        low, high = span.get("from"), span.get("to")
        if low is None and high is None:
            continue
        if constraints.depth_from is not None and high is not None and high < constraints.depth_from:
            continue
        if constraints.depth_to is not None and low is not None and low > constraints.depth_to:
            continue
        return True
    return False
