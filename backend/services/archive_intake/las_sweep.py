"""Batch LAS header sweep over external archive files.

Two speeds: sweep_las_headers preview-parses with lasio (per-curve stats,
max 25 files per call) for ad-hoc deep dives; sweep_las_headlines reads
only file headers (~V/~W/~C sections, no data arrays) for full-archive
surveys in seconds. Slow or broken files fail per-file without aborting.
"""
from __future__ import annotations

from pathlib import Path

from loaders.las_header_parser import parse_well_section
from loaders.las_header_utils import parse_header_line
from loaders.las_section_splitter import split_sections
from services.archive_intake.scan import resolve_root
from services.las_parser_service_parse import parse_las_file

BATCH_LIMIT = 25
HEADLINE_BYTES = 1 << 19


def sweep_las_headers(root: str, rel_paths: list[str]) -> dict:
    resolved = resolve_root(root)
    batch = rel_paths[:BATCH_LIMIT]
    rows: list[dict] = []
    for rel in batch:
        rows.append(_sweep_one(resolved, rel))
    result: dict = {"root": str(resolved), "files": rows, "swept": len(rows)}
    if len(rel_paths) > BATCH_LIMIT:
        result["remaining"] = rel_paths[BATCH_LIMIT:]
    return result


def _sweep_one(resolved: Path, rel: str) -> dict:
    try:
        parsed = parse_las_file(str(resolved / rel), preview_only=True)
    except Exception as exc:
        return {"path": rel, "error": str(exc)[:200]}
    meta = parsed.get("well_metadata", {})
    curves = parsed.get("curves", [])
    return {
        "path": rel,
        "well": meta.get("WELL") or "Unknown",
        "start": meta.get("STRT"),
        "stop": meta.get("STOP"),
        "step": meta.get("STEP"),
        "unit": meta.get("STRT_UNIT"),
        "null": meta.get("NULL"),
        "curve_count": len(curves),
        "mnemonics": [curve.get("mnemonic_original") for curve in curves],
    }


def sweep_las_headlines(root: str, rel_paths: list[str]) -> dict:
    """Header-only sweep: ~V/~W/~C sections without data arrays.

    Milliseconds per file — the survey path for full archives. Returns the
    same row shape as sweep_las_headers minus per-curve stats.
    """
    resolved = resolve_root(root)
    rows = [_headline_one(resolved, rel) for rel in rel_paths]
    return {
        "root": str(resolved),
        "files": rows,
        "swept": len([row for row in rows if "error" not in row]),
    }


def _headline_one(resolved: Path, rel: str) -> dict:
    try:
        with open(resolved / rel, "rb") as handle:
            head = handle.read(HEADLINE_BYTES).decode("utf-8", errors="replace")
        sections = split_sections(head)
        if "WELL" not in sections or "CURVE" not in sections:
            return {"path": rel, "error": "no WELL/CURVE header in first 512KB"}
        meta = parse_well_section(sections["WELL"])
        mnemonics: list[str] = []
        units: dict[str, str] = {}
        for line in sections["CURVE"].splitlines():
            item = parse_header_line(line)
            if item and item[0] not in ("DEPT", "DEPTH"):
                mnemonics.append(item[0])
                units[item[0]] = item[1]
        return {
            "path": rel,
            "well": str(meta.get("WELL") or "Unknown"),
            "start": meta.get("STRT"),
            "stop": meta.get("STOP"),
            "step": meta.get("STEP"),
            "unit": meta.get("STRT_UNIT"),
            "null": meta.get("NULL"),
            "curve_count": len(mnemonics),
            "mnemonics": mnemonics,
        }
    except Exception as exc:
        return {"path": rel, "error": str(exc)[:200]}
