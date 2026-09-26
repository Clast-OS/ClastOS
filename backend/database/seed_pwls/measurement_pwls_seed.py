"""Internal measurement to PWLS seed mappings."""

MEASUREMENT_PWLS_SEED = [
    ("gamma_ray", "gamma ray", "gAPI"), ("bulk_density", "bulk density", "g/cc"),
    ("density_correction", "density correction", "g/cc"), ("photoelectric_factor", "photoelectric factor", "b/e"),
    ("neutron_porosity", "neutron porosity", "v/v"), ("sonic_dt", "compressional slowness", "us/ft"),
    ("sonic_dts", "shear slowness", "us/ft"), ("resistivity_deep", "deep resistivity", "ohm.m"),
    ("resistivity_medium", "medium resistivity", "ohm.m"), ("resistivity_shallow", "shallow resistivity", "ohm.m"),
    ("spontaneous_potential", "spontaneous potential", "mV"), ("caliper", "caliper", "in"),
    ("bit_size", "bit size", "in"), ("temperature", "temperature", "degC"),
    ("vshale", "volume of shale", "v/v"), ("porosity", "porosity", "v/v"),
    ("effective_porosity", "effective porosity", "v/v"), ("water_saturation", "water saturation", "v/v"),
    ("klinkenberg_permeability", "klinkenberg permeability", "mD"), ("air_permeability", "air permeability", "mD"),
    ("brine_permeability", "brine permeability", "mD"), ("specific_permeability_to_brine", "specific permeability to brine", "mD"),
    ("co2_saturation", "co2 saturation", "fraction"), ("kr_co2", "relative permeability to co2", "fraction"),
    ("kr_brine", "relative permeability to brine", "fraction"), ("fractional_flow_co2", "fractional flow of co2", "fraction"),
    ("co2_recovery_pore_space", "co2 recovery pore space", "fraction"), ("co2_recovery_gip", "co2 recovery gas in place", "fraction"),
    ("injection_pressure", "injection pressure", "psia"), ("mercury_saturation", "mercury saturation", "fraction"),
    ("pore_throat_radius", "pore throat radius", "microns"), ("j_function", "j-function", "fraction"),
    ("pressure", "pressure", "pressure"), ("salinity", "salinity", "concentration"),
    ("annulus_temperature", "annulus temperature", "degC"), ("annulus_pressure", "annulus pressure", "pressure"),
    ("borehole_diameter", "borehole diameter", "in"), ("casing_collar_locator", "casing collar locator", ""),
    ("cation_exchange_capacity", "cation exchange capacity", ""), ("water_volume_fraction", "water volume fraction", "v/v"),
    ("attenuation_resistivity", "attenuation resistivity", "ohm.m"), ("drilling_time", "drilling time", "s"),
    # --- PWLS properties present in borehole archives that had no ClastOS
    # measurement. Each maps a distinct physical quantity to a first-class
    # ClastOS measurement; the resolver's PWLS bridge picks them up for every
    # mnemonic whose PWLS property matches. Only unambiguous, physically
    # distinct quantities are added. QC/flag/generic properties (uncertainty,
    # quality indicator, data-presence flags, amount, ratio, threshold, tool
    # status) are intentionally NOT added -- they are not measurements. NMR
    # amplitude and plane angle are NOT added: the PWLS bridge assigns a
    # property non-deterministically for multi-candidate mnemonics, so adding
    # them risks mislabeling (e.g. electromagnetic amplitude -> nmr_amplitude).
    ("count_rate", "count rate", "cps"),
    ("array_conductivity", "array conductivity", "mS/m"),
    ("em_phase_shift", "electromagnetic phase shift", "deg"),
    ("phase_shift_resistivity", "phase shift resistivity", "ohm.m"),
    ("neutron_capture_cross_section", "neutron capture cross section", "b"),
    ("water_holdup", "water holdup", "v/v"),
    ("penetration_rate", "penetration rate", "m/h"),
    ("hole_deviation", "hole deviation", "deg"),
]
