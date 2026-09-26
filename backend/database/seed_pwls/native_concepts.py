"""Curated description→native-measurement concepts for recurring borehole channels.

These are genuine, well-defined physical quantities (drilling, mud, gas, EM/CRIM,
flags) that appear by name in vendor channel descriptions but have no PWLS
property and no curated ClastOS measurement. Each concept returns a native
ClastOS code (the concept slug), which the inventory then registers as a
first-class measurement — so a real channel is never left without an identity.

Concepts are matched on word boundaries (so "unflagged" does not match "flag")
and gated by unit where the unit disambiguates. Ordered most-specific first: a
named gas component ("Chrom 1 Methane") wins over a generic "gas" concept, and
"resistivity attenuation" wins over bare "resistivity".
"""
from __future__ import annotations

# (native_code, [required keyword phrases (all must appear as words)], unit_family or None)
NATIVE_CONCEPTS: list[tuple[str, list[str], str | None]] = [
    # --- EM / CRIM resistivity family (unit ohm.m disambiguates) ---
    ("attenuation_resistivity", ["resistivity attenuation"], "ohm.m"),
    ("phase_shift_resistivity", ["resistivity phase"], "ohm.m"),
    # --- porosity variants ---
    ("bin_porosity", ["bin porosity"], "v/v"),
    ("density_porosity", ["density porosity"], "v/v"),
    # --- gas chromatography components (specific first) ---
    ("methane", ["methane"], "concentration"),
    ("ethane", ["ethane"], "concentration"),
    ("propane", ["propane"], "concentration"),
    ("normal_butane", ["normal butane"], "concentration"),
    ("iso_butane", ["iso butane"], "concentration"),
    ("normal_pentane", ["normal pentane"], "concentration"),
    ("iso_pentane", ["iso pentane"], "concentration"),
    ("total_gas", ["total gas"], None),
    ("gas_ratio", ["gas ratio"], None),
    # --- mud system ---
    ("mud_resistivity", ["mud resistivity"], "ohm.m"),
    ("mud_temperature", ["mud temperature"], "degc"),
    ("mud_flowrate", ["mud flow"], None),
    ("mud_weight", ["mud weight"], None),
    # --- equivalent circulating density ---
    ("equivalent_circulating_density", ["ecd"], None),
    ("equivalent_circulating_density", ["circulating density"], None),
    # --- drilling / bit ---
    ("bit_drilled_distance", ["bit drilled distance"], "m"),
    ("bit_rotating_time", ["bit rotating time"], None),
    ("bit_revolutions", ["bit revolutions"], None),
    ("hook_load", ["hookload"], None),
    ("hook_load", ["hook load"], None),
    ("penetration_rate", ["penetration rate"], None),
    ("weight_on_bit", ["weight on bit"], None),
    ("rotational_speed", ["rotating speed"], None),
    ("rotational_speed", ["rpm"], None),
    ("torque", ["torque"], None),
    # --- acquisition ---
    ("frame_time", ["frame time"], None),
    # --- logging fluids ---
    ("borehole_salinity", ["borehole salinity"], "concentration"),
    # --- generic data-quality / presence flags LAST: a bare "flag" word must
    # never shadow a specific quantity ("methane flag" is methane, checked
    # above). Only pure flag channels land here.
    ("flag", ["flag"], None),
]

# Mnemonic-pattern concepts for channels whose description is an opaque composite
# tag (e.g. "RACEHM:COMPOSITE"). (regex, unit_family or None, native_code).
# The EM/CRIM tool prefixes resistivity-attenuation channels with RA and
# resistivity-phase channels with RP; the ohm.m unit keeps it unambiguous.
MNEMONIC_CONCEPTS: list[tuple[str, str | None, str]] = [
    (r"^RA[A-Z]*", "ohm.m", "attenuation_resistivity"),
    (r"^RP[A-Z]*", "ohm.m", "phase_shift_resistivity"),
]
