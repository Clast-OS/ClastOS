"""Regression lock for reviewed PWLS-property -> ClastOS-measurement aliases.

These are property-level mappings (not raw mnemonic aliases): the mnemonic
still resolves through PWLS to a property, and the property maps to a ClastOS
measurement via the reviewed-alias table. A future seed change that drops one
of these must fail here.
"""
from __future__ import annotations

import duckdb
import pytest

from database.schema import init_schema
from services.semantic_catalog import resolve_semantic

EXPECTED = {
    # caliper family
    "UCAL1": "caliper",          # ultrasonic caliper
    "CALCM": "caliper",          # acoustic caliper
    "CALE_ARC": "caliper",       # electromagnetic caliper
    "DCVE": "caliper",           # density caliper
    # photoelectric factor family
    "UB": "photoelectric_factor",       # volumetric PE factor
    "UGE": "photoelectric_factor",      # matrix volumetric PE factor
    "PEGE": "photoelectric_factor",     # matrix PE factor
    # density family
    "DRHO": "bulk_density",
    "DRHB": "density_correction",       # bulk density correction
    # shale / resistivity / temperature families
    "VSH": "vshale",                    # shale volume fraction
    "RD": "resistivity_deep",           # deep laterolog resistivity
    "RS": "resistivity_shallow",        # shallow laterolog resistivity
    "GTEM": "temperature",              # borehole temperature
    "ACTE": "temperature",              # tool temperature
}


@pytest.fixture
def conn() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect(":memory:")
    init_schema(c, lightweight=False)
    return c


NEW_VOCAB = {
    "A16B_COND": "array_conductivity",
    "P112": "em_phase_shift",
    "P16B": "phase_shift_resistivity",
    "DSIG": "neutron_capture_cross_section",
    "ROP": "penetration_rate",
    "CFWH": "water_holdup",
    "ABFD": "count_rate",
}


def test_reviewed_property_aliases_resolve(conn):
    for mnemonic, expected in EXPECTED.items():
        hit = resolve_semantic(conn, mnemonic, dataset_type="las")
        assert hit["measurement"] == expected, (
            f"{mnemonic} expected {expected}, got {hit['measurement']} "
            f"(via {hit['resolved_via']}, pwls={hit['pwls_name']})"
        )
        assert hit["resolved_via"] == "reviewed_pwls_property_alias"


def test_new_pwls_backed_vocabulary_bridges(conn):
    """New measurement_pwls_map rows make whole PWLS property families resolve."""
    for mnemonic, expected in NEW_VOCAB.items():
        hit = resolve_semantic(conn, mnemonic, dataset_type="las")
        assert hit["measurement"] == expected, (
            f"{mnemonic} expected {expected}, got {hit['measurement']} "
            f"(pwls={hit['pwls_name']})"
        )
        assert hit["resolved_via"] == "pwls_bridge"


def test_reviewed_property_aliases_resolve_stable(conn):
    """Re-resolving the reviewed aliases is stable (registration self-heals)."""
    for mnemonic, expected in EXPECTED.items():
        hit = resolve_semantic(conn, mnemonic, dataset_type="las")
        assert hit["measurement"] == expected, (
            f"{mnemonic} expected {expected}, got {hit['measurement']} "
            f"(via {hit['resolved_via']}, pwls={hit['pwls_name']})"
        )
        assert hit["resolved_via"] == "reviewed_pwls_property_alias"


def test_pwls_native_code_used_and_unknown_stays_unresolved(conn):
    """A channel with a PWLS property but no curated ClastOS code resolves to a
    native code (the property slug, no prefix); unknown columns stay None."""
    tick = resolve_semantic(conn, "TICK_GR", dataset_type="las")
    assert tick["measurement"] == "data_presence_flag"  # native code, no pwls_ prefix
    assert tick["measurement"] != "gamma_ray"  # not conflated with the real measurement
    assert tick["resolved_via"] == "pwls_native"
    unknown = resolve_semantic(conn, "TOTALLY_UNKNOWN_COLUMN_123", dataset_type="las")
    assert unknown.get("measurement") is None
    assert unknown["resolved_via"] == "unresolved"
