"""Systematic digital-log structure inventory for LAS/DLIS/LIS.

Header-only: no bulk channel data arrays. Every curve descriptor is read
from the file itself — LAS ~C header lines, DLIS frame/channel dictionaries,
LIS79 consult/DFSR records — so the per-well measurement matrix is
deterministic and never depends on a user prompt or an LLM guess.

Reuses the existing ClastOS readers (``loaders.dlis_parser.describe_dlis_file``,
``loaders.lis_parser.describe_lis_file``, ``loaders.las_header_*``) so the
inventory uses one parsing path per format.
"""
from __future__ import annotations

import json
import re
import uuid
from typing import Any

from loaders.dlis_parser import describe_dlis_file
from loaders.lis_parser import describe_lis_file
from loaders.las_header_parser import parse_well_section
from loaders.las_header_utils import parse_header_line
from loaders.las_section_splitter import split_sections
from services.semantic_catalog import resolve_semantic

HEADLINE_BYTES = 1 << 19  # first 512KB, same budget as the LAS headline sweep

# Index channels are the depth/time axis of a file, not loadable measurements.
INDEX_MNEMONICS = frozenset({
    "DEPT", "DEPTH", "TDEP", "MD", "TVDSS", "TVD", "FRAMENO", "TIME",
})

_WELL_PATTERN = re.compile(
    r"\b\d{1,2}[/_-]\d{1,2}-[A-Z0-9][A-Z0-9_-]*"
    r"(?:\s+(?:BT\d*|T\d+|SR|[A-Z])(?=\s|/|$))?\b",
    re.I,
)

# Filename-only tokens that are never well names (run/date artefacts from
# production/integrity logging filenames, report numbers, curve tags).
_NON_WELL_TOKENS = ("INF", "DST", "PB", "EOWR", "MWD", "LWD", "CPI")
# Trailing file/report tags glued onto a well token in a filename.
_TRAILING_TAG_SUFFIX = re.compile(r"[._-](CPI|CORE|BIO|DEN|DIP|MDT|EOWR)$", re.I)


def _longest_match(text: str) -> str | None:
    # A "NO_" prefix (Norwegian licence prefix) glues onto the well token and
    # kills the \b word boundary, so strip it before matching.
    text = re.sub(r"(?i)(?<![A-Z])NO[ _-]*(?=\d)", "", text)
    matches = _WELL_PATTERN.findall(text)
    if not matches:
        return None
    return max(matches, key=len)


def canonical_well_name(token: str | None) -> str:
    """Canonicalize one raw well token to `QQ/B-WW ST` form.

    Merges spelling variants of the same wellbore: ``15_9-F-1 A``,
    ``NO_15/9-F-1_A``, ``15-09-19-A`` and ``15/9-F-15A`` all canonicalize to
    ``15/9-F-1 A`` / ``15/9-19 A`` / ``15/9-F-15 A``. Sidetracks (``A``–``D``,
    ``T2``, ``BT2``, ``SR``, ``S``) are preserved as a space-separated suffix
    so distinct wellbores never merge into their parent.
    """
    if not token:
        return "UNATTRIBUTED"
    t = str(token).upper().strip().replace("!", "/")
    t = re.sub(r"^NO[ _-]+", "", t)  # Norwegian "NO 15/9-..." prefix
    t = _TRAILING_TAG_SUFFIX.sub("", t)
    # Join split sidetracks ("19B T2" -> "19BT2") before the suffix split.
    t = re.sub(r"(?<=\d)([A-Z])\s+(T\d+|BT\d*|SR)\b", r"\1\2", t)
    # Unify the quadrant/block separator: 15_9-... / 15-09-19... -> 15/9-... / 15/09-19...
    t = re.sub(r"^(\d{1,2})[_-](?=\d)", r"\1/", t, count=1)
    if "/" not in t:
        return "UNATTRIBUTED"
    head, _, tail = t.partition("/")
    # Zero-padded block/well numbers: 09 -> 9, F-09 -> F-9.
    tail = re.sub(r"^0+(\d)", r"\1", tail)
    tail = re.sub(r"([A-Z]-)0+(\d)", r"\1\2", tail)
    # Missing dash in F-number: F15 -> F-15, F15S -> F-15 S.
    tail = re.sub(r"\bF(\d+)([A-Z]*)$", lambda m: f"F-{m.group(1)}" + (f" {m.group(2)}" if m.group(2) else ""), tail)
    # Split the sidetrack suffix: trailing " A" / "-A" / "_A" / attached "A".
    sidetrack: str | None = None
    m = re.search(r"[ _-](BT\d*|T\d+|SR|[A-Z])$", tail)
    if m:
        sidetrack = m.group(1)
        tail = tail[: m.start()]
    else:
        m2 = re.search(r"(F-\d+)([A-Z])$", tail) or re.search(r"(\d+)(BT\d*|T\d+|SR)$", tail)
        if m2:
            tail, sidetrack = tail[: m2.start(2)], m2.group(2)
    tail = tail.rstrip("_- ")
    if not re.fullmatch(r"\d{1,2}-[A-Z0-9][A-Z0-9_-]*", tail):
        return "UNATTRIBUTED"
    base = f"{head}/{tail}"
    return f"{base} {sidetrack}" if sidetrack else base


def _segment_well(segment: str, *, filename: bool = False) -> str | None:
    """Well token from one path segment, or None."""
    seg = segment.strip()
    if not seg:
        return None
    if filename and "INF" in seg.upper():
        return None  # production run filenames embed dates, not wells
    match = _longest_match(seg)
    if not match:
        return None
    if filename:
        match = _TRAILING_TAG_SUFFIX.sub("", match)
    canon = canonical_well_name(match)
    return canon if canon != "UNATTRIBUTED" else None


def detect_well(value: str | None) -> str:
    """Normalize a well name from a header value or a relative path.

    Paths are resolved segment by segment: directory segments win over the
    filename (production filenames embed *dates* like ``2014-01-26_1-3_INF_1``
    that otherwise match the well pattern), and a full-string match
    containing a quadrant slash (``15/9-F-1``) is trusted directly so header
    values such as ``NO_15/9-19_A`` or ``15/9-F-1/DEN`` resolve correctly.
    """
    if not value:
        return "UNATTRIBUTED"
    text = str(value)
    direct = _longest_match(text)
    if direct and "/" in direct:
        canon = canonical_well_name(direct)
        if canon != "UNATTRIBUTED":
            return canon
    if "/" in text or "\\" in text:
        segments = re.split(r"[\\/]", text)
        for segment in segments[:-1]:
            hit = _segment_well(segment)
            if hit:
                return hit
        hit = _segment_well(segments[-1], filename=True)
        return hit or "UNATTRIBUTED"
    if direct:
        return canonical_well_name(direct)
    return "UNATTRIBUTED"


def resolve_well(header_well: str | None, rel_path: str | None) -> str:
    """Combine a file-header well with its archive-path well.

    Either side may be imprecise (LFP headers record ``15/9-19`` for BT2/A/SR
    content; composite headers may hold junk like ``TEST_SAMAP``). When one
    canonical candidate extends the other (``15/9-19 BT2`` vs ``15/9-19``) the
    more specific wins; on genuine conflict the header is authoritative.
    """
    from_header = detect_well(header_well) if header_well else "UNATTRIBUTED"
    from_path = detect_well(rel_path) if rel_path else "UNATTRIBUTED"
    if from_header == "UNATTRIBUTED":
        return from_path
    if from_path == "UNATTRIBUTED":
        return from_header
    if from_header == from_path:
        return from_header
    if from_path.startswith(from_header + " "):
        return from_path
    if from_header.startswith(from_path + " "):
        return from_header
    return from_header


def _header_number(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return None if number != number else number  # drop NaN


def _variant_sections(head: str) -> dict[str, list[str]]:
    """Split on full `~Section` names (the LAS splitter conflates variants)."""
    sections: dict[str, list[str]] = {}
    current: str | None = None
    for raw in head.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("~"):
            current = line[1:].strip()
            sections.setdefault(current, [])
        elif current is not None:
            sections[current].append(raw.rstrip())
    return sections


def _variant_header_line(line: str) -> tuple | None:
    """Parse `MNEM[.UNIT] value : description` splitting on the LAST colon.

    Variant files stamp STRT/STOP as timestamps (`00:23:28 02-Jun-09`) whose
    colons defeat the standard first-colon split; rpartition keeps the whole
    timestamp in the value so numeric coercion cleanly yields None.
    """
    if not line or line.startswith("#") or line.startswith("~"):
        return None
    head, sep, desc = line.rpartition(":")
    if not sep or "." not in head:
        return None
    dot_idx = head.find(".")
    mnemonic = head[:dot_idx].strip().upper()
    if not mnemonic:
        return None
    rest = head[dot_idx + 1:].strip()
    parts = rest.split(None, 1)
    if len(parts) == 2:
        unit, value = parts[0].strip(), parts[1].strip()
    elif len(parts) == 1 and re.fullmatch(r"-?[\d.]+", parts[0]):
        unit, value = "", parts[0]
    elif len(parts) == 1:
        unit, value = "", parts[0]
    else:
        unit, value = "", ""
    return mnemonic, unit, value, desc.strip()


def _probe_las_variant(path: str, head: str) -> dict[str, Any]:
    """Probe non-standard LAS dialects (e.g. Schlumberger FPWD pressure runs).

    These files carry `~Well Information Block` / `~Phase_Definition_*`
    sections instead of `~W/~C`, and are time-indexed at a station depth
    (STRT/STOP are timestamps). Curves resolve through the same cascade;
    depth spans collapse to the station MD when the `~Parameter` block gives
    one, else stay null rather than mixing time into depth envelopes.
    """
    sections = _variant_sections(head)
    well_lines = sections.get("Well Information Block", [])
    if not well_lines:
        raise RuntimeError("no WELL/CURVE header in first 512KB")
    meta: dict[str, Any] = {}
    for line in well_lines:
        item = _variant_header_line(line)
        if item and item[0]:
            mnemonic, unit, value, _description = item
            meta[mnemonic] = value
            meta[f"{mnemonic}_UNIT"] = unit or None
    param: dict[str, Any] = {}
    for line in sections.get("Parameter", []):
        item = _variant_header_line(line)
        if item and item[0]:
            param[item[0]] = item[2]
            param[f"{item[0]}_UNIT"] = item[1] or None
    station_md = _header_number(param.get("MD"))
    station_unit = param.get("MD_UNIT") or None
    curves = []
    for name, lines in sections.items():
        if not name.lower().startswith("phase_definition"):
            continue
        for line in lines:
            item = _variant_header_line(line)
            if not item:
                continue
            mnemonic, unit, _value, description = item
            if not mnemonic:
                continue
            is_index = mnemonic.upper() in INDEX_MNEMONICS
            curves.append({
                "mnemonic": mnemonic,
                "unit": unit or None,
                "description": description or None,
                "role": "index" if is_index else "curve",
                "depth_from": station_md,
                "depth_to": station_md,
                "depth_unit": station_unit,
                "frame": None,
                "logical_file": None,
            })
    if not curves:
        raise RuntimeError("no WELL/CURVE header in first 512KB")
    measured = [curve for curve in curves if curve["role"] == "curve"]
    return {
        "status": "probed",
        "format": "las",
        "variant": "time_indexed_station",
        "well": str(meta.get("WELL") or "") or None,
        "start": _header_number(meta.get("STRT")),
        "stop": _header_number(meta.get("STOP")),
        "step": _header_number(meta.get("STEP")),
        "unit": meta.get("STRT_UNIT") or None,
        "null": _header_number(meta.get("NULL")),
        "station_md": station_md,
        "station_tvd": _header_number(param.get("TVD")),
        "curve_count": len(measured),
        "mnemonics": [curve["mnemonic"] for curve in measured],
        "curves": curves,
        "frames": [],
        "error": None,
    }
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return None if number != number else number  # drop NaN


def _probe_las(path: str) -> dict[str, Any]:
    with open(path, "rb") as handle:
        head = handle.read(HEADLINE_BYTES).decode("utf-8", errors="replace")
    sections = split_sections(head)
    if "WELL" not in sections or "CURVE" not in sections:
        return _probe_las_variant(path, head)
    meta = parse_well_section(sections["WELL"])
    start = _header_number(meta.get("STRT"))
    stop = _header_number(meta.get("STOP"))
    depth_unit = str(meta.get("STRT_UNIT") or "") or None
    curves = []
    for line in sections["CURVE"].splitlines():
        item = parse_header_line(line)
        if not item:
            continue
        mnemonic, unit, _value, description = item
        if not mnemonic:
            continue
        is_index = mnemonic.upper() in INDEX_MNEMONICS
        curves.append({
            "mnemonic": mnemonic,
            "unit": unit or None,
            "description": description or None,
            "role": "index" if is_index else "curve",
            "depth_from": start,
            "depth_to": stop,
            "depth_unit": depth_unit,
            "frame": None,
            "logical_file": None,
        })
    measured = [curve for curve in curves if curve["role"] == "curve"]
    return {
        "status": "probed",
        "format": "las",
        "well": str(meta.get("WELL") or "") or None,
        "start": start,
        "stop": stop,
        "step": _header_number(meta.get("STEP")),
        "unit": depth_unit,
        "null": _header_number(meta.get("NULL")),
        "curve_count": len(measured),
        "mnemonics": [curve["mnemonic"] for curve in measured],
        "curves": curves,
        "frames": [],
        "error": None,
    }


def _curve_from_channel(
    channel: dict[str, Any], frame: dict[str, Any], logical_index: int, channel_index: int,
) -> dict[str, Any] | None:
    mnemonic = str(channel.get("name") or "")
    if not mnemonic or mnemonic.upper() in INDEX_MNEMONICS:
        return None
    if mnemonic == frame.get("index_channel"):
        return None
    return {
        "mnemonic": mnemonic,
        "unit": channel.get("unit") or None,
        "description": channel.get("description") or None,
        "role": "curve",
        "depth_from": _header_number(frame.get("index_min")),
        "depth_to": _header_number(frame.get("index_max")),
        "depth_unit": frame.get("index_unit") or None,
        "frame": frame.get("name"),
        "logical_file": logical_index,
        "tool": channel.get("tool") or None,
    }


def _probe_dlis(path: str) -> dict[str, Any]:
    return _probe_described(describe_dlis_file(path), "dlis")


def _probe_lis(path: str) -> dict[str, Any]:
    return _probe_described(describe_lis_file(path), "lis")


def _probe_described(described: dict[str, Any], fmt: str) -> dict[str, Any]:
    curves: list[dict[str, Any]] = []
    frames: list[dict[str, Any]] = []
    for logical in described.get("logical_files", []):
        logical_index = int(logical.get("index", 0))
        for frame in logical.get("frames", []):
            channels = frame.get("channels", []) or []
            frames.append({
                "name": frame.get("name"),
                "logical_file": logical_index,
                "index_type": frame.get("index_type"),
                "index_channel": frame.get("index_channel"),
                "index_unit": frame.get("index_unit"),
                "index_min": _header_number(frame.get("index_min")),
                "index_max": _header_number(frame.get("index_max")),
                "depth_indexed": bool(frame.get("depth_indexed")),
                "channel_count": len(channels),
            })
            if not frame.get("depth_indexed"):
                continue
            if frame.get("x_span_frames") is not None and frame.get("x_span_frames") == 0:
                continue  # template pass with no data frames: nothing loadable
            for channel_index, channel in enumerate(channels):
                curve = _curve_from_channel(channel, frame, logical_index, channel_index)
                if curve is not None:
                    curves.append(curve)
    well_meta = described.get("well_metadata", {}) or {}
    measured = [curve for curve in curves if curve["role"] == "curve"]
    return {
        "status": "probed",
        "format": fmt,
        "well": str(well_meta.get("WELL") or "") or None,
        "start": _header_number(well_meta.get("STRT")),
        "stop": _header_number(well_meta.get("STOP")),
        "unit": well_meta.get("STRT_UNIT") or None,
        "curve_count": len(measured),
        "mnemonics": sorted({curve["mnemonic"] for curve in measured}),
        "curves": curves,
        "frames": frames,
        "logical_file_count": len(described.get("logical_files", [])),
        "error": None,
    }


def probe_log_structure(path: str) -> dict[str, Any]:
    """Header-only structure probe for one digital log.

    Returns a normalized dict with ``status=probed`` and one curve descriptor
    per measurement channel (with depth range and provenance), or
    ``status=error`` with a message when the file cannot be read.
    """
    lowered = str(path).lower()
    try:
        if lowered.endswith(".las"):
            return _probe_las(path)
        if lowered.endswith(".dlis"):
            try:
                return _probe_dlis(path)
            except Exception as exc:
                return {
                    "status": "unparsed_format", "format": "dlis",
                    "well": None, "curves": [], "frames": [], "mnemonics": [],
                    "curve_count": 0,
                    "error": f"DLIS structure not readable ({exc})",
                }
        if lowered.endswith(".lis"):
            try:
                return _probe_lis(path)
            except Exception as exc:
                return {
                    "status": "unparsed_format", "format": "lis",
                    "well": None, "curves": [], "frames": [], "mnemonics": [],
                    "curve_count": 0,
                    "error": f"LIS structure not readable ({exc})",
                }
        return {"status": "skipped", "format": None, "well": None, "curves": [], "frames": [],
                "mnemonics": [], "curve_count": 0, "error": None}
    except Exception as exc:
        return {
            "status": "error", "format": None, "well": None, "curves": [], "frames": [],
            "mnemonics": [], "curve_count": 0, "error": str(exc)[:400],
        }


def _pwls_tools_bulk(conn, mnemonics: list[str]) -> dict[str, dict[str, Any]]:
    """Look up candidate acquiring tools for many mnemonics in one query.

    Returns a map of normalized mnemonic -> {tool_code, tool_name, generic_type,
    logging_method}. This is a dictionary heuristic ("a tool known to produce
    this mnemonic"), NOT acquisition evidence: common mnemonics are produced by
    dozens of tools (GR alone maps to 100+), so the single pick below is the
    alphabetically-first tool_code purely for determinism. Per-curve tool
    attribution requires the file's own tool metadata.
    """
    norms = sorted({re.sub(r"[^a-z0-9]+", "", (m or "").lower()) for m in mnemonics if m})
    if not norms:
        return {}
    placeholders = ", ".join("?" for _ in norms)
    rows = conn.execute(
        f"SELECT m.mnemonic_norm, m.tool_code, t.marketing_name, t.generic_type, t.logging_method "
        f"FROM pwls_curve_tool_map m "
        f"LEFT JOIN pwls_tools t ON t.tool_code = m.tool_code "
        f"WHERE m.mnemonic_norm IN ({placeholders}) "
        f"ORDER BY m.mnemonic_norm, m.tool_code",
        norms,
    ).fetchall()
    out: dict[str, dict[str, Any]] = {}
    for mnemonic_norm, tool_code, marketing_name, generic_type, logging_method in rows:
        out.setdefault(mnemonic_norm, {
            "tool_code": tool_code,
            "tool_name": marketing_name or tool_code,
            "generic_type": generic_type,
            "logging_method": logging_method,
        })
    return out


def _register_native_pwls(conn, semantic: dict[str, Any]) -> None:
    """Incorporate a PWLS-native identity as a first-class ClastOS measurement.

    The resolver returns a native code (the PWLS property slug) for any channel
    whose PWLS property has no curated internal code. Registering it here adds a
    row to ``measurement_pwls_map`` so the code becomes a native ClastOS
    measurement; the normal PWLS bridge then resolves it directly on later runs.
    Curated rows are never overwritten, and a code already tied to a different
    property is left alone.
    """
    via = semantic.get("resolved_via")
    code = semantic.get("measurement")
    if via == "pwls_native":
        prop = semantic.get("pwls_name")
        source = "pwls_native"
        desc = f"PWLS property '{prop}' incorporated as a native ClastOS measurement"
    elif via == "native_concept":
        prop = None
        source = "native_concept"
        desc = f"Native ClastOS concept '{code}' from channel description"
    else:
        return
    if not code:
        return
    row = conn.execute(
        "SELECT pwls_name FROM measurement_pwls_map WHERE internal_code = ? LIMIT 1",
        [code],
    ).fetchone()
    if row and prop and (row[0] or "").lower() != str(prop).lower():
        return
    if row and not prop and (row[0] or ""):
        return  # already a curated/registered measurement; leave it alone
    conn.execute(
        "INSERT INTO measurement_pwls_map (internal_code, pwls_name, pwls_guid, canonical_unit, source, description) "
        "VALUES (?, ?, ?, ?, ?, ?) "
        "ON CONFLICT (internal_code) DO UPDATE SET canonical_unit = COALESCE(excluded.canonical_unit, measurement_pwls_map.canonical_unit)",
        [code, prop, semantic.get("pwls_guid"), semantic.get("canonical_unit"), source, desc],
    )


def persist_log_semantics(conn, asset_id: str, probe: dict[str, Any]) -> int:
    """Persist one normalized curve row per (mnemonic, depth span, frame, logical file).

    Resolves each curve through the shared PWLS/ClastOS resolver *with* its
    description and unit in a single call, so the documented cascade order
    (description match before native-PWLS identity) is what actually gets
    persisted. Stores depth range plus per-curve provenance in
    ``evidence_json``. Replaces any prior active semantics for the asset so
    re-probes are clean.
    """
    conn.execute(
        "UPDATE inventory_semantics SET is_active = FALSE WHERE asset_id = ? AND is_active = TRUE",
        [asset_id],
    )
    curves = probe.get("curves") or []
    # One bulk tool lookup for every distinct mnemonic in this asset.
    tool_map = _pwls_tools_bulk(conn, [c.get("mnemonic") for c in curves if c.get("role") == "curve"])
    cache: dict[tuple, dict[str, Any]] = {}
    seen: set[tuple] = set()
    inserted = 0
    for curve in curves:
        if curve.get("role") != "curve":
            continue
        mnemonic = curve.get("mnemonic")
        if not mnemonic:
            continue
        key = (mnemonic, curve.get("depth_from"), curve.get("depth_to"),
               curve.get("depth_unit"), curve.get("frame"), curve.get("logical_file"))
        if key in seen:
            continue
        seen.add(key)
        dkey = (mnemonic, curve.get("description"), curve.get("unit"))
        if dkey not in cache:
            cache[dkey] = resolve_semantic(
                conn, mnemonic, dataset_type=probe.get("format"),
                description=curve.get("description"), unit=curve.get("unit"),
            )
        semantic = cache[dkey]
        _register_native_pwls(conn, semantic)
        tool = tool_map.get(re.sub(r"[^a-z0-9]+", "", (mnemonic or "").lower()))
        evidence = {
            "format": probe.get("format"),
            "unit": curve.get("unit"),
            "description": curve.get("description"),
            "frame": curve.get("frame"),
            "logical_file": curve.get("logical_file"),
            "depth_indexed": probe.get("format") == "las" or bool(curve.get("frame")),
            "acquired_tool": curve.get("tool"),
            "pwls_tool": tool,
        }
        conn.execute(
            "INSERT INTO inventory_semantics (semantic_id, asset_id, source_name, "
            "measurement_code, pwls_name, pwls_guid, canonical_unit, "
            "osdu_business_value_srn, osdu_family_srn, osdu_main_family_srn, osdu_type_srn, "
            "mapping_status, mapping_method, evidence_json, depth_from, depth_to, depth_unit, valid_pct) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [uuid.uuid4().hex, asset_id, mnemonic,
             semantic.get("measurement"), semantic.get("pwls_name"), semantic.get("pwls_guid"),
             semantic.get("canonical_unit"),
             semantic["osdu"]["business_value_srn"], semantic["osdu"]["family_srn"],
             semantic["osdu"]["main_family_srn"], semantic["osdu"]["type_srn"],
             semantic.get("mapping_status"), semantic.get("resolved_via"),
             json.dumps(evidence, ensure_ascii=False, default=str),
             curve.get("depth_from"), curve.get("depth_to"), curve.get("depth_unit"), None],
        )
        inserted += 1
    return inserted
