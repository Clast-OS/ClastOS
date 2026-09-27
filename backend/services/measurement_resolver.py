"""Layer 2 — measurement resolver service.

Given a raw column name (from an RCA/SCAL/CSV header or a LAS mnemonic),
return the internal measurement code + provenance. This is the engine
behind the ImportWizard column-mapping grid and the LAS loader's
auto-detect step.

Resolver cascade (highest confidence first):
  1. exact match in lab_column_aliases         (source='seed' or 'learned')
  2. normalised match in lab_column_aliases    (punctuation/case-insensitive)
  3. PWLS bridge: pwls_curve_aliases → pwls_properties → measurement_pwls_map
     (a property carrying an approved reviewed alias outranks one that only has
     a seed row — this is what keeps NPHI as `neutron_porosity` rather than the
     vaguer `porosity` it also matches as a generic PWLS property)
  4. token heuristic on pwls_properties tree walk (substring on property_name)
  5. description+unit match: when the source also supplies a human channel
     description and a unit, phrase-match it against the PWLS measurement
     vocabulary, gated by a QC/tool-channel blocklist and a unit-family check
  6. native PWLS identity: when a channel resolved to a real PWLS property but
     no curated ClastOS code exists, the property is incorporated as a native
     ClastOS measurement whose internal code is the property slug
     ("count rate" -> "count_rate"); the inventory layer registers the code so
     it becomes first-class and the normal bridge picks it up thereafter
  7. unresolved — confidence 0, pwls_guid/unit null

Steps 5 and 6 are deterministic, conservative fallbacks. The description step
only fires when the description names exactly one known measurement phrase, is
not a QC/flag/tool channel, and the observed unit is compatible. The
native-PWLS step gives a channel the standard PWLS property as its identity so
nothing is discarded just because ClastOS has not curated a code for it yet.

Curated internal codes always win over a native PWLS code, so this never
relabels a known measurement; it only gives an identity to channels that would
otherwise be unmapped.

Every resolved row includes a `resolved_via` tag so the UI can render the
right badge ("learned from you", "PWLS match", "guess") and the audit
trail can explain how the mapping was chosen.

Determinism matters here: the inventory layer persists these rows as the audit
record of what a file contained, so the same mnemonic must always resolve the
same way. Vendor company codes tie, so every PWLS candidate query carries an
explicit property-name tiebreaker rather than relying on row order.
"""
from __future__ import annotations

import re
import uuid
from typing import Any, Dict, Iterable, List, Optional, Tuple

from database.seed_pwls.native_concepts import MNEMONIC_CONCEPTS, NATIVE_CONCEPTS
from database.seed_pwls.synthetic_prefix_map import (
    SYNTHETIC_PREFIX_MAP,
    SYNTHETIC_PREFIXES,
    _TRANSFORM_QUALIFIERS,
)


def norm(raw: Optional[str]) -> str:
    """Collapse punctuation + case so K_inf, K-inf, KINF all align."""
    return re.sub(r"[^a-z0-9]+", "", (raw or "").lower())


def _pick_alias_row(
    rows: Iterable[tuple], lab_vendor: Optional[str] = None
) -> Optional[tuple]:
    """Order alias hits by vendor-specificity.

    Preference:
    1. exact vendor match
    2. generic row (NULL vendor)
    3. any other vendor
    """
    best = None
    best_rank = 99
    want = (lab_vendor or "").strip().lower()
    for row in rows:
        vendor = (row[3] or "").strip().lower() if len(row) > 3 else ""
        if want and vendor == want:
            rank = 0
        elif not vendor:
            rank = 1
        else:
            rank = 2
        if rank < best_rank:
            best = row
            best_rank = rank
    return best


def _step1_exact_alias(
    conn, raw_name: str, dataset_type: Optional[str], lab_vendor: Optional[str]
) -> Optional[Dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT raw_name, measurement, pwls_guid, lab_vendor, canonical_unit, source
          FROM lab_column_aliases
         WHERE raw_name = ?
           AND (? IS NULL OR dataset_type = ? OR dataset_type IS NULL)
        """,
        [raw_name, dataset_type, dataset_type],
    ).fetchall()
    hit = _pick_alias_row(rows, lab_vendor)
    if not hit:
        return None
    return {
        "source_column": raw_name,
        "measurement": hit[1],
        "pwls_guid": hit[2],
        "canonical_unit": hit[4],
        "confidence": 1.0,
        "resolved_via": f"exact:{hit[5] or 'seed'}",
    }


def _step2_norm_alias(
    conn, raw_name: str, dataset_type: Optional[str], lab_vendor: Optional[str]
) -> Optional[Dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT raw_name, measurement, pwls_guid, lab_vendor, canonical_unit, source
          FROM lab_column_aliases
         WHERE raw_name_norm = ?
           AND (? IS NULL OR dataset_type = ? OR dataset_type IS NULL)
        """,
        [norm(raw_name), dataset_type, dataset_type],
    ).fetchall()
    hit = _pick_alias_row(rows, lab_vendor)
    if not hit:
        return None
    return {
        "source_column": raw_name,
        "measurement": hit[1],
        "pwls_guid": hit[2],
        "canonical_unit": hit[4],
        "confidence": 0.95,
        "resolved_via": f"norm:{hit[5] or 'seed'}",
    }


_BRIDGE_CANDIDATE_SQL = """
    SELECT a.property_name,
           p.property_id,
           m.internal_code,
           m.canonical_unit
      FROM pwls_curve_aliases a
      LEFT JOIN pwls_properties p
        ON LOWER(p.property_name) = LOWER(a.property_name)
      LEFT JOIN measurement_pwls_map m
        ON LOWER(m.pwls_name) = LOWER(a.property_name)
     WHERE a.mnemonic_norm = ?
     ORDER BY a.company_code NULLS LAST, LOWER(a.property_name)
"""


def _reviewed_for_properties(
    conn, property_names: list[str]
) -> dict[str, str]:
    """Approved reviewed-alias targets for these PWLS property names, lowercased.

    Queried for every candidate rather than only the one that sorts first,
    because which of a mnemonic's properties wins must not be decided by vendor
    company code.
    """
    if not property_names:
        return {}
    placeholders = ",".join("?" for _ in property_names)
    try:
        rows = conn.execute(
            "SELECT pwls_name, measurement FROM semantic_alias_reviews "
            "WHERE status = 'approved' AND scope = 'global' AND is_active = TRUE "
            f"AND LOWER(pwls_name) IN ({placeholders})",
            [str(name).lower() for name in property_names],
        ).fetchall()
    except Exception:
        # A project database created before semantic_alias_reviews existed.
        return {}
    return {str(row[0]).lower(): row[1] for row in rows if row[1]}


def _step3_pwls_bridge(conn, raw_name: str) -> Optional[Dict[str, Any]]:
    row = conn.execute(_BRIDGE_CANDIDATE_SQL + " LIMIT 1", [norm(raw_name)]).fetchone()
    if not row:
        return None

    # A mnemonic can carry several PWLS properties across vendors. NPHI is both
    # a generic "porosity" and a specific "thermal neutron porosity", and the
    # generic one sorts first, which used to hand neutron logs the vague
    # `porosity` code. A property a human has reviewed outranks one that only
    # has a bulk seed row, so a reviewed candidate is promoted here. Mnemonics
    # with no reviewed candidate keep the row they always got.
    reviewed_by_property = _reviewed_for_properties(conn, [row[0]])
    if str(row[0]).lower() not in reviewed_by_property:
        candidates = conn.execute(_BRIDGE_CANDIDATE_SQL, [norm(raw_name)]).fetchall()
        reviewed_by_property = _reviewed_for_properties(
            conn, [candidate[0] for candidate in candidates]
        )
        preferred = next(
            (c for c in candidates if str(c[0]).lower() in reviewed_by_property), None
        )
        if preferred is not None:
            row = preferred
    reviewed = reviewed_by_property.get(str(row[0]).lower())
    if reviewed:
        return {
            "source_column": raw_name,
            "measurement": reviewed,
            "pwls_guid": row[1],
            "canonical_unit": row[3],
            "confidence": 0.9,
            "resolved_via": "reviewed_pwls_property_alias",
            "pwls_name": row[0],
        }
    measurement = row[2]
    if measurement:
        return {
            "source_column": raw_name,
            "measurement": measurement,
            "pwls_guid": row[1],
            "canonical_unit": row[3],
            "confidence": 0.85,
            "resolved_via": "pwls_bridge",
            "pwls_name": row[0],
        }
    return {
        "source_column": raw_name,
        "measurement": None,
        "pwls_guid": row[1],
        "canonical_unit": None,
        "confidence": 0.85,
        "resolved_via": "pwls_unmapped",
        "pwls_name": row[0],
    }


def _tokenize(raw_name: str) -> List[str]:
    parts = re.split(r"[^a-z0-9]+", (raw_name or "").lower())
    stop = {
        "and",
        "the",
        "for",
        "from",
        "with",
        "value",
        "values",
        "fraction",
        "ratio",
    }
    return [p for p in parts if p and len(p) > 2 and p not in stop]


def _step4_token_guess(conn, raw_name: str) -> Optional[Dict[str, Any]]:
    tokens = _tokenize(raw_name)
    if not tokens:
        return None
    rows = conn.execute(
        """
        SELECT p.property_name,
               p.property_id,
               m.internal_code,
               m.canonical_unit
          FROM pwls_properties p
          LEFT JOIN measurement_pwls_map m
            ON LOWER(m.pwls_name) = LOWER(p.property_name)
         WHERE p.property_name IS NOT NULL
        """
    ).fetchall()
    for prop_name, guid, internal_code, canonical_unit in rows:
        hay = (prop_name or "").lower()
        if all(t in hay for t in tokens):
            if internal_code:
                return {
                    "source_column": raw_name,
                    "measurement": internal_code,
                    "pwls_guid": guid,
                    "canonical_unit": canonical_unit,
                    "confidence": 0.45,
                    "resolved_via": "token_guess",
                    "pwls_name": prop_name,
                }
            return {
                "source_column": raw_name,
                "measurement": None,
                "pwls_guid": guid,
                "canonical_unit": None,
                "confidence": 0.45,
                "resolved_via": "token_pwls_unmapped",
                "pwls_name": prop_name,
            }
    return None


# --- description+unit fallback -------------------------------------------------
# Token stems that mark a channel description as QC / flag / tool housekeeping
# rather than a physical measurement. Any description containing one of these
# as a whole token stem is rejected before phrase matching.
_QC_DESCRIPTION_STEMS = frozenset({
    "qualit", "indic", "flag", "uncertaint", "status", "confid", "error",
    "valid", "present", "switch", "allow", "disallow", "sampl", "wave",
    "minimum", "maximum", "ratio", "edit", "chang", "byte", "digit", "tick",
    "text", "string", "channel", "index", "cursor", "trigger", "value",
    "relat", "bearing", "spike", "window", "raw", "tool", "detector",
})

# canonical unit (lower) -> compatible observed unit strings (lower)
_UNIT_FAMILIES: Dict[str, set] = {
    "gapi": {"gapi", "api", "cps", "counts", "gapi."},
    "g/cc": {"g/cc", "g/cm3", "g/ccm", "g/cm³", "kg/m3", "gcm3", "g.cm-3"},
    "v/v": {"v/v", "v/v_decimal", "v/vdecimal", "%", "fraction", "p.u.",
            "porosity", "dec", "unitless", "dimensionless", "frac", "v/v."},
    "ohm.m": {"ohm.m", "ohm-m", "ohmm", "ohm m", "ohm/m", "ohmm.", "ohmsquaremeter", "ohm.metre"},
    "degc": {"degc", "c", "degf", "f", "celsius", "fahrenheit", "°c", "degreec"},
    "pressure": {"psi", "psia", "bar", "kpa", "mpa", "pa", "pressure", "kpaabs", "barabs", "psid"},
    "in": {"in", "inch", "inches", "in.", "mm", "cm"},
    "us/ft": {"us/ft", "us/m", "usft", "us per ft", "μs/ft", "us/ft.", "us/f",
              "microseconds/ft", "u.s./ft", "us/ft(us/ft)", "usec/ft"},
    "mv": {"mv", "millivolt"},
    "concentration": {"ppm", "mg/l", "ppt", "g/l", "concentration", "mm", "mgl",
                      "mol/l", "wt%", "mg/liter"},
    "s": {"s", "sec", "second", "seconds", "ms", "millisecond", "milliseconds"},
    "microns": {"micron", "microns", "um"},
    "md": {"md", "millidarcy", "millidarcies"},
    "b": {"b", "barn", "barns", "c.u.", "capture units"},
    "cps": {"cps", "counts", "count rate"},
    "mS/m": {"ms/m", "mmho/m", "s/m"},
    "deg": {"deg", "degree", "degrees", "°"},
    "m": {"m", "meter", "meters", "metre", "m.", "ft", "f", "foot", "feet"},
    "m/h": {"m/h", "m/min", "ft/min", "m/hr", "m/s", "ft/s"},
}


def _norm_words(value: Any) -> str:
    # Split on all non-alphanumeric separators so mnemonic-style descriptions
    # ("SAND_FLAG:CPI:rC:0001") expose their words for boundary matching.
    return " ".join(re.sub(r"[^a-z0-9]+", " ", str(value or "").lower()).split())


def _is_qc_description(desc: str) -> bool:
    return any(token.startswith(stem) for token in desc.split() for stem in _QC_DESCRIPTION_STEMS)


def _description_units_compatible(canonical_unit: Optional[str], observed_units: Iterable[Any]) -> bool:
    if not observed_units:
        return True  # no unit to contradict
    family = _UNIT_FAMILIES.get(str(canonical_unit or "").lower(), {str(canonical_unit or "").lower()})
    observed = {str(u or "").strip().lower() for u in observed_units if u}
    return bool(observed & family)
# Mnemonic stems that mark a channel as QC / flag / sample housekeeping rather
# than a physical measurement. A channel whose *name* carries one of these is
# never given a curated identity from a generic description phrase: vendor
# descriptions on QC channels are terse ("Gamma Ray") and would otherwise
# conflate the QC channel with the real measurement.
_MNEMONIC_QC_STEMS = ("flag", "tick", "samp", "qual", "test", "chk")


def _mnemonic_looks_qc(raw_name: str | None) -> bool:
    name = re.sub(r"[^a-z0-9]+", "", (raw_name or "").lower())
    return any(stem in name for stem in _MNEMONIC_QC_STEMS)
# vendor wording -> PWLS phrasing, applied to descriptions before phrase matching
_DESC_SYNONYMS = {
    "annular": "annulus",
    "diameter": "size",
    "dia": "diameter",
    "resistivities": "resistivity",
    "sp": "spontaneous potential",
}

def _normalize_synonyms(text: str) -> str:
    """Map common vendor wording onto PWLS phrasing (annular->annulus, etc.)."""
    t = text
    for src, dst in _DESC_SYNONYMS.items():
        t = re.sub(rf"\b{re.escape(src)}\b", dst, t)
    return t


def _slowness_measurement(desc: str) -> Optional[str]:
    """Disambiguate sonic/slowness descriptions into compressional/shear/stoneley."""
    if "slowness" not in desc and "sonic" not in desc and "transit time" not in desc:
        return None
    if "shear" in desc or re.search(r"\b(st|dt s|dts)\b", desc):
        return "sonic_dts"
    if "stoneley" in desc or "st" == desc.strip():
        return "stoneley_slowness"
    # compressional is the default acoustic slowness
    return "sonic_dt"


_NARROW_QC_STEMS = frozenset({
    "qualit", "indic", "uncertaint", "sampl", "wave", "valid",
    "status", "error", "confid", "raw", "detector",
})


def _is_narrow_qc(desc: str) -> bool:
    return any(token.startswith(stem) for token in desc.split() for stem in _NARROW_QC_STEMS)


def _words_match(desc: str, phrase: str) -> bool:
    """Word-boundary match so 'flag' does not match 'unflagged'."""
    return re.search(rf"\b{re.escape(phrase)}\b", desc) is not None


def _step_native_concept(conn, desc: str, units: Iterable[Any]) -> Optional[Dict[str, Any]]:
    """Match a channel description against curated native measurement concepts.

    Fires only when every keyword phrase of a concept appears (word-boundary) in
    the (unit-gated) description, returning a native ClastOS code.
    """
    for code, keywords, unit in NATIVE_CONCEPTS:
        if all(_words_match(desc, kw) for kw in keywords):
            if unit and not _description_units_compatible(unit, units):
                continue
            return {
                "source_column": None,
                "measurement": code,
                "pwls_guid": None,
                "canonical_unit": unit,
                "confidence": 0.55,
                "resolved_via": "native_concept",
                "pwls_name": None,
            }
    return None


def _step_mnemonic_concept(conn, raw_name: str, unit: Optional[str]) -> Optional[Dict[str, Any]]:
    """Mnemonic-pattern concepts for opaque composite channels (EM/CRIM RA/RP)."""
    name = str(raw_name or "").upper()
    for pattern, required_unit, code in MNEMONIC_CONCEPTS:
        if re.match(pattern, name):
            if required_unit and unit and not _description_units_compatible(required_unit, [unit]):
                continue
            return {
                "source_column": raw_name,
                "measurement": code,
                "pwls_guid": None,
                "canonical_unit": required_unit,
                "confidence": 0.55,
                "resolved_via": "native_concept",
                "pwls_name": None,
            }
    return None


def _step5_description_match(conn, description: str, units: Iterable[Any],
                             raw_name: Optional[str] = None) -> Optional[Dict[str, Any]]:
    """Phrase-match a channel description against the PWLS measurement vocabulary.

    Conservative: fires only for an exact, unambiguous measurement phrase, and
    never for QC/flag/tool-channel descriptions. Returns None otherwise.
    """
    desc = _normalize_synonyms(_norm_words(description))
    if not desc:
        return None
    # Native concepts are specific, curated keyword sets, so they run before the
    # broad QC blocklist (which would otherwise reject legitimate names like
    # "Gas Ratio" or "Maximum Hookload"). Still guard against sample/QC channels.
    if not _is_narrow_qc(desc):
        concept = _step_native_concept(conn, desc, units)
        if concept:
            concept["source_column"] = raw_name
            return concept
    if _is_qc_description(desc):
        return None
    if raw_name and _mnemonic_looks_qc(raw_name):
        # QC-named channel (flag/tick/sample/test/...): its terse vendor
        # description must not promote it to a curated physical measurement.
        # Native concepts (checked above) and the PWLS-native identity still
        # apply, so the channel keeps an honest QC/native identity.
        return None
    slowness = _slowness_measurement(desc)
    if slowness and _description_units_compatible("us/ft", units):
        return {
            "source_column": raw_name,
            "measurement": slowness,
            "pwls_guid": None,
            "canonical_unit": "us/ft",
            "confidence": 0.6,
            "resolved_via": "description_match",
            "pwls_name": "compressional slowness" if slowness == "sonic_dt" else "shear slowness",
        }
    rows = conn.execute(
        "SELECT m.internal_code, m.pwls_name, m.canonical_unit "
        "FROM measurement_pwls_map m "
        "WHERE m.pwls_name IS NOT NULL AND m.pwls_name <> ''"
    ).fetchall()
    hits = []
    for internal_code, pwls_name, canonical_unit in rows:
        phrase = _norm_words(pwls_name)
        if phrase and f" {phrase} " in f" {desc} ":
            hits.append((len(phrase.split()), internal_code, pwls_name, canonical_unit))
    if not hits:
        return None
    # Prefer the most specific (longest) matching phrase so a specific
    # property (e.g. "annulus pressure") wins over its substring (e.g. "pressure").
    hits.sort(key=lambda h: -h[0])
    _, internal_code, pwls_name, canonical_unit = hits[0]
    if not _description_units_compatible(canonical_unit, units):
        return None
    return {
        "source_column": None,
        "measurement": internal_code,
        "pwls_guid": None,
        "canonical_unit": canonical_unit,
        "confidence": 0.5,
        "resolved_via": "description_match",
        "pwls_name": pwls_name,
    }


def _code_conflicts(conn, code: str, prop: str) -> bool:
    """True if `code` is already a measurement tied to a different PWLS property."""
    row = conn.execute(
        "SELECT pwls_name FROM measurement_pwls_map WHERE internal_code = ? LIMIT 1",
        [code],
    ).fetchone()
    return bool(row and (row[0] or "").lower() != str(prop or "").lower())


def _slug(value: Any) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(value or "").lower()).strip("_")


def _strip_transform(token: str) -> str:
    for qual in _TRANSFORM_QUALIFIERS:
        if token.endswith(qual) and len(token) > len(qual):
            return token[: -len(qual)]
    return token


def _step_synthetic_prefix(conn, raw_name: str, unit: Optional[str]) -> Optional[Dict[str, Any]]:
    """Resolve a synthetic-prefixed mnemonic (e.g. LFP_DT -> DT) to its base curve.

    Strips the synthetic prefix and any trailing transform qualifier, then looks
    the base token up in the curated synthetic-prefix map, requiring the observed
    unit to match when the entry declares one.
    """
    name = str(raw_name or "").upper()
    # Synthetic data-quality flags (LFP_<BASE>FLAG) are a data-presence flag.
    if name.startswith(SYNTHETIC_PREFIXES) and name.endswith("FLAG"):
        return {
            "source_column": raw_name,
            "measurement": "flag",
            "pwls_guid": None,
            "canonical_unit": None,
            "confidence": 0.7,
            "resolved_via": "synthetic_prefix",
            "pwls_name": "flag",
        }
    for prefix in SYNTHETIC_PREFIXES:
        if not name.startswith(prefix):
            continue
        rest = name[len(prefix):]
        base = _strip_transform(rest.split("_")[0])
        entry = SYNTHETIC_PREFIX_MAP.get(base)
        if not entry:
            continue
        required_unit, measurement = entry
        if required_unit and unit and not _description_units_compatible(required_unit, [unit]):
            continue
        return {
            "source_column": raw_name,
            "measurement": measurement,
            "pwls_guid": None,
            "canonical_unit": required_unit,
            "confidence": 0.7,
            "resolved_via": "synthetic_prefix",
            "pwls_name": base,
        }
    return None
def resolve_column(
    conn,
    raw_name: str,
    *,
    dataset_type: Optional[str] = None,
    lab_vendor: Optional[str] = None,
    description: Optional[str] = None,
    unit: Optional[str] = None,
) -> Dict[str, Any]:
    """Resolve one source column into the canonical measurement identity."""
    first_unresolved: Optional[Dict[str, Any]] = None
    desc_qc = bool(description) and _is_qc_description(_norm_words(description))
    for step in (
        _step1_exact_alias,
        _step2_norm_alias,
        _step3_pwls_bridge,
        _step4_token_guess,
    ):
        try:
            hit = (
                step(conn, raw_name, dataset_type, lab_vendor)
                if step in (_step1_exact_alias, _step2_norm_alias)
                else step(conn, raw_name)
            )
        except TypeError:
            hit = step(conn, raw_name)  # defensive fallback
        if hit:
            if step is _step4_token_guess and desc_qc:
                # A substring guess from an opaque mnemonic must not override
                # what the description already says is a QC/sample channel.
                continue
            if hit.get("measurement"):
                return hit
            if first_unresolved is None:
                first_unresolved = hit
    mnemonic_concept = _step_mnemonic_concept(conn, raw_name, unit)
    if mnemonic_concept:
        return mnemonic_concept
    synth = _step_synthetic_prefix(conn, raw_name, unit)
    if synth:
        return synth
    if description:
        fallback = _step5_description_match(conn, description, [unit] if unit else [], raw_name)
        if fallback:
            fallback["source_column"] = raw_name
            return fallback
    # Native PWLS identity: when a channel resolved to a real PWLS property but
    # no curated ClastOS internal code exists, incorporate the property as a
    # native ClastOS measurement whose internal code is the property slug
    # ("count rate" -> "count_rate"). The inventory layer registers the code in
    # measurement_pwls_map so it becomes a first-class measurement; the normal
    # PWLS bridge then resolves it directly on later runs. Curated codes always
    # win, and a slug already claimed by a different property is never reused.
    if first_unresolved is not None and first_unresolved.get("pwls_name") and not first_unresolved.get("measurement"):
        prop = first_unresolved["pwls_name"]
        code = _slug(prop)
        if code and not _code_conflicts(conn, code, prop):
            return {
                "source_column": raw_name,
                "measurement": code,
                "pwls_guid": first_unresolved.get("pwls_guid"),
                "canonical_unit": None,
                "confidence": 0.7,
                "resolved_via": "pwls_native",
                "pwls_name": prop,
            }
    if first_unresolved is not None:
        return first_unresolved
    return {
        "source_column": raw_name,
        "measurement": None,
        "pwls_guid": None,
        "canonical_unit": None,
        "confidence": 0.0,
        "resolved_via": "unresolved",
    }


def resolve_columns(
    conn,
    raw_names: Iterable[str],
    *,
    dataset_type: Optional[str] = None,
    lab_vendor: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Batch wrapper — preserves input order for the mapping grid."""
    return [
        resolve_column(
            conn,
            raw,
            dataset_type=dataset_type,
            lab_vendor=lab_vendor,
        )
        for raw in raw_names
    ]


def learn_alias(
    conn,
    raw_name: str,
    measurement: str,
    *,
    dataset_type: Optional[str] = None,
    lab_vendor: Optional[str] = None,
    added_by: Optional[str] = None,
    source: str = "learned",
) -> Dict[str, Any]:
    """Persist a user-confirmed mapping back into lab_column_aliases."""
    n = norm(raw_name)
    row = conn.execute(
        """
        SELECT id, uses_count, canonical_unit, pwls_guid
          FROM lab_column_aliases
         WHERE raw_name_norm = ?
           AND COALESCE(dataset_type, '') = COALESCE(?, '')
           AND COALESCE(lab_vendor, '') = COALESCE(?, '')
         LIMIT 1
        """,
        [n, dataset_type, lab_vendor],
    ).fetchone()

    if row:
        conn.execute(
            """
            UPDATE lab_column_aliases
               SET raw_name = ?,
                   measurement = ?,
                   source = ?,
                   uses_count = COALESCE(uses_count, 0) + 1,
                   last_used = CURRENT_TIMESTAMP,
                   added_by = COALESCE(?, added_by)
             WHERE id = ?
            """,
            [raw_name, measurement, source, added_by, row[0]],
        )
        return {
            "status": "updated",
            "id": row[0],
            "raw_name": raw_name,
            "measurement": measurement,
            "uses_count": int(row[1] or 0) + 1,
        }

    meta = conn.execute(
        """
        SELECT pwls_guid, canonical_unit
          FROM measurement_pwls_map
         WHERE internal_code = ?
         LIMIT 1
        """,
        [measurement],
    ).fetchone()
    alias_id = str(uuid.uuid4())
    conn.execute(
        """
        INSERT INTO lab_column_aliases (
            id, raw_name, raw_name_norm, measurement, pwls_guid,
            canonical_unit, lab_vendor, dataset_type, source,
            confidence, uses_count, last_used, added_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1.0, 1, CURRENT_TIMESTAMP, ?)
        """,
        [
            alias_id,
            raw_name,
            n,
            measurement,
            meta[0] if meta else None,
            meta[1] if meta else None,
            lab_vendor,
            dataset_type,
            source,
            added_by,
        ],
    )
    return {
        "status": "inserted",
        "id": alias_id,
        "raw_name": raw_name,
        "measurement": measurement,
        "uses_count": 1,
    }
