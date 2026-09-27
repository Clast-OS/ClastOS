"""Log-family signatures: what a tool measures, in the log analyst's words.

A log family is a petrophysical grouping ("this is an acoustic log", "this is
magnetic resonance") that sits *above* a measurement code. Measurement codes
name channels; a family names the tool that made them. Inventory intents need
the family axis because users ask for tools, not mnemonics: "find the acoustic
logs", "look for magnetic resonance".

Matching is a deterministic substring test over resolved measurement codes and
acquiring-tool names. No LLM, no prompt inference: a family is reported only
when the well actually carries a channel the family is defined by, so it never
appears speculatively.

``keywords`` are matched as substrings and must be long enough to be
diagnostic. Short codes that would match inside longer words (``k``, ``u``,
``ca``) live in ``exact_tokens`` instead and only match a whole ``_``-delimited
segment of a measurement code, so ``k`` cannot light up ``porosity_index``.
"""
from __future__ import annotations

from typing import Any, Iterable

# --- family signatures (label, required substrings, whole-segment codes) ---
LOG_FAMILIES: list[dict[str, Any]] = [
    {
        "id": "image_log",
        "label": "Image log",
        "keywords": ("azimuthal_", "image_", "_image", "gamma_image", "acoustic_image"),
        "exact_tokens": (),
    },
    {
        "id": "dipole_shear",
        "label": "Dipole shear / sonic waveform",
        "keywords": ("acoustic_slowness", "shear_slowness", "sonic_dts", "phase_shift_resistivity"),
        "exact_tokens": (),
    },
    {
        "id": "spectral_gamma_neutron",
        "label": "Spectral gamma / neutron",
        "keywords": ("spectral_", "elemental", "gamma_ray_density", "spontaneous_polarization"),
        "exact_tokens": ("k", "th", "u", "pef", "al", "ca", "si", "fe", "cl", "ti", "mn"),
    },
    {
        "id": "nuclear",
        "label": "Nuclear (GR / NPHI / density)",
        "keywords": ("neutron_porosity", "gamma_ray", "photoelectric_factor", "natural_gamma"),
        "exact_tokens": (),
    },
    {
        "id": "electromagnetic_resistivity",
        "label": "Electromagnetic resistivity",
        "keywords": ("resistivity_deep", "resistivity_medium", "resistivity_shallow",
                     "array_conductivity", "attenuation_resistivity", "phase_shift_resistivity"),
        "exact_tokens": (),
    },
    {
        "id": "acoustic_sonic",
        "label": "Acoustic / sonic",
        "keywords": ("sonic_dt", "acoustic_slowness", "acoustic_velocity",
                     "acoustic_travel_time", "sonic_dts"),
        "exact_tokens": (),
    },
    {
        "id": "magnetic_resonance",
        "label": "Magnetic resonance (NMR / MRIL)",
        "keywords": ("magnetic_resonance", "magnetic_resonanc", "relaxation",
                     "nmr_", "mr_log", "cmwr", "cmpt", "t1_lor", "t2_lor", "t2_free"),
        "exact_tokens": ("t1", "t2", "t1e", "t2e"),
    },
    {
        "id": "elemental_capture",
        "label": "Elemental capture spectroscopy",
        "keywords": ("elemental", "spectroscopy", "capture_mode", "ecs_",
                     "geochemical_", "natural_gamma_ray_densit"),
        "exact_tokens": ("pef", "pe", "k", "th", "u", "al", "ca", "si", "fe", "cl", "ti", "mn"),
    },
    {
        "id": "pressure",
        "label": "Pressure",
        "keywords": ("pressure", "annulus_pressure"),
        "exact_tokens": (),
    },
    {
        "id": "temperature",
        "label": "Temperature",
        "keywords": ("temperature", "annulus_temperature"),
        "exact_tokens": (),
    },
    {
        "id": "permeability",
        "label": "Permeability",
        "keywords": ("permeability",),
        "exact_tokens": (),
    },
    {
        "id": "mdt_mwd",
        "label": "Drilling (MDT / MWD)",
        "keywords": ("mdt", "mwd", "bit_", "mud_", "weight_on_bit", "hook_load",
                     "penetration_rate", "rotational_speed", "torque",
                     "equivalent_circulating_density"),
        "exact_tokens": (),
    },
    {
        "id": "production_log",
        "label": "Production log",
        "keywords": ("gas_oil_ratio", "total_gas", "methane", "oil_", "water_"),
        "exact_tokens": ("gor",),
    },
]

_FAMILIES_BY_ID = {item["id"]: item for item in LOG_FAMILIES}


def _segment_hit(measurement: str, tokens: Iterable[str]) -> bool:
    segments = set(measurement.split("_"))
    return any(token in segments for token in tokens)


def _hits(measurement: str, family: dict[str, Any]) -> bool:
    lowered = measurement.lower()
    if any(keyword in lowered for keyword in family["keywords"]):
        return True
    return bool(family["exact_tokens"]) and _segment_hit(lowered, family["exact_tokens"])


def families_for(measurements: Iterable[str], log_tools: Iterable[str] = ()) -> list[str]:
    """Ids of the log families a well's resolved measurements and tools support."""
    codes = {str(item or "").lower() for item in measurements if item}
    tools = {str(item or "").lower() for item in log_tools if item}
    found = []
    for family in LOG_FAMILIES:
        by_measurement = any(_hits(code, family) for code in codes)
        by_tool = any(
            any(keyword in tool for keyword in family["keywords"]) for tool in tools
        )
        if by_measurement or by_tool:
            found.append(family["id"])
    return sorted(set(found))


def family_evidence(measurements: Iterable[str], family_id: str) -> list[str]:
    """Measurement codes that made a family match, so a report is auditable."""
    family = _FAMILIES_BY_ID.get(family_id)
    if not family:
        return []
    return sorted({str(m).lower() for m in measurements if m and _hits(str(m).lower(), family)})


def list_log_families() -> list[dict[str, Any]]:
    """Vocabulary for the Inventory tab picker and intent validation."""
    return [
        {"id": item["id"], "label": item["label"],
         "keywords": list(item["keywords"]), "exact_tokens": list(item["exact_tokens"])}
        for item in LOG_FAMILIES
    ]
