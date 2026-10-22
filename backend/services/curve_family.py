"""Curve family classification, PWLS-first.

Chain: mnemonic -> pwls_curve_aliases -> property -> walk
pwls_properties parents -> first FAMILY_MAP hit wins.

PWLS mislabels a few vendor mnemonics (known: LLD -> property "ratio"),
so MNEMONIC_OVERRIDES pins those explicitly instead of growing a parallel
regex universe. Unmatched mnemonics resolve to OTHER (alias candidates).
"""
from __future__ import annotations

from services.measurement_resolver import norm

OTHER = "OTHER"
_MAX_DEPTH = 12

# PWLS property (lowercased) -> PINN-style family code. Matched walking up
# from the specific property, so DTC hits "compressional slowness" first
# (SONIC_DTC) while DTS lands on "acoustic slowness" (SONIC_DTS).
FAMILY_MAP = {
    "gamma ray": "GR",
    "bulk density": "DENSITY",
    "density": "DENSITY",
    "thermal neutron porosity": "NEUTRON",
    "neutron porosity": "NEUTRON",
    "apparent porosity": "NEUTRON",
    "compressional slowness": "SONIC_DTC",
    "interval transit time": "SONIC_DTC",
    "acoustic slowness": "SONIC_DTS",
    "deep resistivity": "RES_DEEP",
    "deep induction resistivity": "RES_DEEP",
    "medium resistivity": "RES_MED",
    "resistivity": "RES_MED",
    "shallow resistivity": "RES_SHALLOW",
    "micro spherically focused resistivity": "RES_SHALLOW",
    "borehole diameter": "CALIPER",
    "inside diameter": "CALIPER",
    "diameter": "CALIPER",
    "caliper": "CALIPER",
    "bit size": "CALIPER",
    "photoelectric factor": "PE",
    "spontaneous potential": "SP",
}

# PWLS's own bad entries: mnemonic -> family. LLD maps to property
# "ratio" upstream, which would otherwise resolve to OTHER.
MNEMONIC_OVERRIDES = {
    "LLD": "RES_DEEP",
}


def resolve_family(conn, mnemonic: str | None) -> str:
    name = (mnemonic or "").strip()
    if not name:
        return OTHER
    upper = name.upper()
    # Sonic STC outputs: the mnemonic itself encodes P vs S, which the PWLS
    # alias table has no row for. Prefix matching keeps versioned names
    # (STC_P_R_2) in the right family. The RT_* QC pair deliberately stays OTHER.
    if upper.startswith("STC_P_"):
        return "SONIC_DTC"
    if upper.startswith("STC_S_"):
        return "SONIC_DTS"
    override = MNEMONIC_OVERRIDES.get(upper)
    if override:
        return override
    row = conn.execute(
        "SELECT property_name FROM pwls_curve_aliases WHERE mnemonic_norm = ? LIMIT 1",
        [norm(name)],
    ).fetchone()
    if not row or not row[0]:
        return OTHER
    prop = str(row[0])
    for _ in range(_MAX_DEPTH):
        hit = FAMILY_MAP.get(prop.strip().lower())
        if hit:
            return hit
        parent = conn.execute(
            "SELECT parent_name FROM pwls_properties WHERE property_name = ? LIMIT 1",
            [prop],
        ).fetchone()
        if not parent or not parent[0]:
            return OTHER
        prop = str(parent[0])
    return OTHER


def valid_count(flags) -> int:
    """Samples marked good (quality flag 0)."""
    try:
        return int(sum(1 for flag in flags if int(flag) == 0))
    except TypeError:
        return 0
