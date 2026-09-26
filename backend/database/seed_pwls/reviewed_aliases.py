"""Reviewed PWLS property-to-ClastOS mappings.

These are property-level semantic mappings, not raw mnemonic aliases. Raw
mnemonics still resolve through PWLS; these rows close reviewed gaps where a
PWLS property is semantically equivalent to an existing ClastOS measurement.
"""
from __future__ import annotations

import json
import uuid

REVIEWED_ALIASES = (
    ("thermal neutron porosity", "neutron_porosity"),
    ("nominal borehole diameter", "caliper"),
    ("borehole diameter", "caliper"),
    ("deep induction resistivity", "resistivity_deep"),
    ("medium induction resistivity", "resistivity_medium"),
    ("nom borehole diameter", "caliper"),
    ("shallow induction resistivity", "resistivity_shallow"),
    ("salinity", "salinity"), ("annulus temperature", "annulus_temperature"),
    ("annulus pressure", "annulus_pressure"), ("casing collar locator", "casing_collar_locator"),
    ("cation exchange capacity", "cation_exchange_capacity"),
    ("water volume fraction", "water_volume_fraction"),
    ("attenuation resistivity", "attenuation_resistivity"), ("drilling time", "drilling_time"),
    # Caliper family: every caliper variant is the same borehole-diameter measurement.
    ("ultrasonic caliper", "caliper"), ("acoustic caliper", "caliper"),
    ("electromagnetic caliper", "caliper"), ("density caliper", "caliper"),
    # Photoelectric factor family (matrix/volumetric are corrected forms of the same factor).
    ("volumetric photoelectric factor", "photoelectric_factor"),
    ("matrix photoelectric factor", "photoelectric_factor"),
    ("matrix volumetric photoelectric factor", "photoelectric_factor"),
    # Density / density correction.
    ("density", "bulk_density"), ("bulk density correction", "density_correction"),
    # Shale volume fraction is the volume-of-shale measurement.
    ("shale volume fraction", "vshale"),
    # Laterolog deep/shallow resistivity map to the matching induction depths.
    ("deep laterolog resistivity", "resistivity_deep"),
    ("shallow laterolog resistivity", "resistivity_shallow"),
    # Downhole temperature variants are the borehole temperature measurement.
    ("borehole temperature", "temperature"), ("tool temperature", "temperature"),
)


def seed_reviewed_aliases(conn) -> int:
    for pwls_name, measurement in REVIEWED_ALIASES:
        conn.execute(
            "INSERT INTO semantic_alias_reviews (alias_id, pwls_name, measurement, scope, status, source, evidence_json) "
            "VALUES (?, ?, ?, 'global', 'approved', 'pwls', ?) "
            "ON CONFLICT (pwls_name, measurement, scope) DO UPDATE SET status = 'approved', "
            "source = 'pwls', evidence_json = excluded.evidence_json, is_active = TRUE",
            [uuid.uuid4().hex, pwls_name, measurement,
             json.dumps({"method": "reviewed_pwls_property_mapping", "source": "OSDU PWLS catalog"})],
        )
    return len(REVIEWED_ALIASES)
