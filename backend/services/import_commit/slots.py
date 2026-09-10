from __future__ import annotations

RCA_SLOTS = {
    "sample_number": "sample_number",
    "sample_depth": "depth",
    "depth": "depth",
    "klinkenberg_permeability": "klinkenberg_perm",
    "air_permeability": "air_perm",
    "brine_permeability": "brine_perm",
    "porosity": "porosity",
    "grain_density": "grain_density",
    "length": "length_cm",
    "diameter": "diameter_cm",
    "area": "area_cm2",
    "pore_volume": "pore_volume_cm3",
    "net_confining_stress": "net_confining_stress",
    "plug_type": "plug_type",
    "stratigraphic_unit": "stratigraphic_unit",
    "comments": "comments",
}
SCAL_RELPERM_SLOTS = {
    "sample_number": "sample_number",
    "sample_depth": "sample_depth",
    "temperature": "temperature_c",
    "pore_pressure": "pore_pressure_psi",
    "net_confining_stress": "net_confining_stress_psi",
    "porosity": "porosity",
    "klinkenberg_permeability": "klinkenberg_perm_md",
    "brine_saturation": "initial_brine_sat",
    "specific_permeability_to_brine": "specific_perm_brine_md",
    "co2_saturation": "co2_saturation",
    "co2_brine_kr_ratio": "co2_brine_kr_ratio",
    "kr_co2": "kr_co2",
    "kr_brine": "kr_brine",
    "fractional_flow_co2": "fractional_flow_co2",
    "co2_recovery_pore_space": "co2_recovery_pore_space",
    "co2_recovery_gip": "co2_recovery_gip",
}
SCAL_CURVE_SLOTS = {
    "sample_number": "sample_id",
    "injection_pressure": "injection_pressure_psia",
    "mercury_saturation": "mercury_saturation_vp",
    "equiv_water_saturation": "equiv_water_saturation_vp",
    "pore_throat_radius": "pore_throat_radius_microns",
    "normalized_pore_size_distribution": "norm_pore_size_dist_fn",
    "j_function": "j_function",
    "normalized_permeability_distribution": "norm_perm_dist_fn",
    "height_above_fwl": "height_above_fwl_m",
}
SLOT_TABLE = {
    "rca": ("rca_basic_properties", RCA_SLOTS, "rca_extra_measurements"),
    "scal_relperm": (
        "scal_relative_permeability",
        SCAL_RELPERM_SLOTS,
        "scal_extra_measurements",
    ),
    "scal_curve": ("scal_curve_data", SCAL_CURVE_SLOTS, "scal_extra_measurements"),
}
