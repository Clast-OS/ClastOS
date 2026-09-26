"""Curated mapping for synthetic-prefix mnemonic families.

Some archives prefix standard curve names with a synthetic/derived tag (the
Volve LFP_* family is ``LFP_<BASE>``). The prefix and any trailing transform
qualifier (``_LOG``, ``_B``, ``_SYNT``, ...) are naming conventions, not physical
meaning. This table maps the *base* token — disambiguated by its unit — to the
right ClastOS measurement, so the resolver can strip the synthetic wrapper and
resolve the real curve underneath.

Entries are ``(base_token, unit_needed_or_None, measurement)``. When a unit is
given, the observed channel unit must be in that unit's family, which is what
keeps e.g. ``PR`` (dimensionless) a poisson ratio while ``PRESS`` (bar) is a
pressure. Flags/lithology markers and clearly non-measurement tokens are
intentionally absent so they stay unresolved rather than being mislabeled.
"""
from __future__ import annotations

# base token -> (required unit family or None, ClastOS measurement)
SYNTHETIC_PREFIX_MAP: dict[str, tuple[str | None, str]] = {
    # --- slowness / sonic (us/ft) ---
    "DT": ("us/ft", "sonic_dt"),
    "DTS": ("us/ft", "sonic_dts"),
    "DTP": ("us/ft", "sonic_dt"),
    # --- density (g/cm3) ---
    "RHOB": ("g/cc", "bulk_density"),
    "RHOBFAR": ("g/cc", "bulk_density"),
    "RHOBSH": ("g/cc", "bulk_density"),
    "RHOBSHNC": ("g/cc", "bulk_density"),
    "RHOG": ("g/cc", "grain_density"),
    # --- porosity (v/v) ---
    "NPHI": ("v/v", "neutron_porosity"),
    "NPHISH": ("v/v", "neutron_porosity"),
    "PHIE": ("v/v", "effective_porosity"),
    "PHIEC": ("v/v", "effective_porosity"),
    "PHIEWC": ("v/v", "effective_porosity"),
    "PHIT": ("v/v", "porosity"),
    "PHITC": ("v/v", "porosity"),
    "PHITWC": ("v/v", "porosity"),
    # --- geometry (in) ---
    "CALI": ("in", "caliper"),
    "BS": ("in", "bit_size"),
    "BDIA": ("in", "bit_size"),
    # --- volume fractions / saturation (v/v) ---
    "BVWE": ("v/v", "water_volume_fraction"),
    "BVWT": ("v/v", "water_volume_fraction"),
    "SWE": ("v/v", "water_saturation"),
    "SWEC": ("v/v", "water_saturation"),
    "SWT": ("v/v", "water_saturation"),
    "SWTC": ("v/v", "water_saturation"),
    "VSH": ("v/v", "vshale"),
    "VSHDRY": ("v/v", "vshale"),
    "VSHDN": ("v/v", "vshale"),
    "VCARB": ("v/v", "carbonate_volume_fraction"),
    "VQRTZ": ("v/v", "quartz_volume_fraction"),
    # --- pressures ---
    "PRESS": (None, "pressure"),
    "APRESM": (None, "annulus_pressure"),
    "BPRESM": (None, "pressure"),
    # --- resistivity (ohm.m) ---
    "RT": ("ohm.m", "resistivity_deep"),
    "RXO": ("ohm.m", "resistivity_shallow"),
    "RSH": ("ohm.m", "shaliness"),
    # --- misc ---
    "PR": (None, "poisson_ratio"),
    "TEMP": ("degC", "temperature"),
    "SAL": ("concentration", "salinity"),
    "GR": ("gAPI", "gamma_ray"),
    "TVD": ("m", "true_vertical_depth"),
    "TVDSS": ("m", "subsea_vertical_depth"),
}

# Prefixes that wrap a standard base token with a synthetic/derived tag.
SYNTHETIC_PREFIXES = ("LFP_",)

# Trailing qualifiers that are naming conventions, stripped before base lookup.
_TRANSFORM_QUALIFIERS = (
    "_LOG", "_SYNT", "_RAW", "_PROC", "_QC", "_CONF", "_FLAG", "_B", "_G",
    "_O", "_V", "_C", "_T", "_N", "_P",
)
