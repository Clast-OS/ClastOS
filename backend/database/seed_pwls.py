"""Seed Layer 0 catalog tables from bundled PWLS JSON files.

Prefers the repo-root ``PWLS/`` bundle when present and falls back to the
legacy ``backend/database/data/`` location. Any missing slice degrades to a
small built-in seed so the app still boots and tests still run.
"""
from __future__ import annotations
import json
import os
import re
import uuid
from typing import Any, Optional

MODULE_DIR = os.path.dirname(__file__)
LEGACY_DATA_DIR = os.path.join(MODULE_DIR, "data")
REPO_ROOT = os.path.abspath(os.path.join(MODULE_DIR, "..", ".."))
PWLS_BUNDLE_DIR = os.path.join(REPO_ROOT, "PWLS")

FILE_CANDIDATES = {
    "companies.json": ["companies.json"],
    "tools.json": ["tools.json"],
    "curvesByTool.json": ["curvesByTool.json"],
    "curves.json": ["curves.json"],
    "pwls_properties.json": ["properties.json", "pwls_properties.json"],
}

FALLBACK_COMPANIES = [(440, "Schlumberger")]

FALLBACK_TOOLS = [
    ("HDRS-H", 440, "HDRS", "Platform Express", "HILT Density and Rxo Sonde - H", None, "Wireline"),
]

FALLBACK_CURVE_TOOL_MAP = [("RHOZ", 440, "HDRS-H")]

FALLBACK_CURVE_ALIASES = [
    ("RHOZ", 440, "bulk density", "mass per volume", "Standard Resolution Formation Density"),
    ("GR", None, "gamma ray", "api gamma ray", "Gamma Ray"),
]

FALLBACK_PROPERTIES = [
    ("8cf38da3-e98e-4134-a186-1c6f562d6430", "bulk density", "mass per volume", None, "Bulk density", "density", 565, False),
    ("3b175b84-45f0-430c-a41e-289cda2c5d04", "gamma ray", "api gamma ray", None, "Gamma ray", "property", 100, False),
    ("00000000-0000-0000-0000-000000000001", "mercury saturation", "dimensionless", None, "Mercury saturation", "property", 200, False),
    ("00000000-0000-0000-0000-000000000002", "j-function", "dimensionless", None, "J-function", "property", 201, False),
    ("00000000-0000-0000-0000-000000000003", "klinkenberg permeability", "permeability", None, "Klinkenberg permeability", "property", 202, False),
    ("00000000-0000-0000-0000-000000000004", "air permeability", "permeability", None, "Air permeability", "property", 203, False),
    ("00000000-0000-0000-0000-000000000005", "brine permeability", "permeability", None, "Brine permeability", "property", 204, False),
    ("00000000-0000-0000-0000-000000000006", "specific permeability to brine", "permeability", None, "Specific permeability to brine", "property", 205, False),
    ("00000000-0000-0000-0000-000000000007", "porosity", "dimensionless", None, "Porosity", "property", 206, False),
    ("00000000-0000-0000-0000-000000000008", "effective porosity", "dimensionless", None, "Effective porosity", "property", 207, False),
    ("00000000-0000-0000-0000-000000000009", "water saturation", "dimensionless", None, "Water saturation", "property", 208, False),
    ("00000000-0000-0000-0000-000000000010", "temperature", "temperature", None, "Temperature", "property", 209, False),
]


def _load(name: str) -> Any:
    path = _resolve_file(name)
    if not os.path.exists(path):
        print(f"[pwls-seed] missing {name}, skipping")
        return None
    try:
        with open(path, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except Exception as exc:
        print(f"[pwls-seed] failed reading {name}: {exc}")
        return None


def _norm(s: Optional[str]) -> str:
    return re.sub(r"[^a-z0-9]+", "", (s or "").lower())


def _populated(conn, table: str, threshold: int = 1) -> bool:
    try:
        row = conn.execute(f"SELECT COUNT(*) FROM {table}").fetchone()
        return bool(row and row[0] >= threshold)
    except Exception:
        return False


def _resolve_file(name: str) -> str:
    candidates = FILE_CANDIDATES.get(name, [name])
    for base_dir in (PWLS_BUNDLE_DIR, LEGACY_DATA_DIR):
        for candidate in candidates:
            path = os.path.join(base_dir, candidate)
            if os.path.exists(path):
                return path
    return os.path.join(PWLS_BUNDLE_DIR, candidates[0])


def _json_path(name: str) -> str:
    return _resolve_file(name).replace("'", "''")


def _seed_companies(conn) -> None:
    if _populated(conn, "pwls_companies", 10):
        return
    path = _resolve_file("companies.json")
    if not os.path.exists(path):
        for company_code, company_name in FALLBACK_COMPANIES:
            conn.execute(
                "INSERT OR REPLACE INTO pwls_companies (company_code, company_name) VALUES (?, ?)",
                [company_code, company_name],
            )
        return
    conn.execute(
        f"""
        INSERT OR REPLACE INTO pwls_companies (company_code, company_name)
        SELECT companyCode, name
        FROM read_json_auto('{_json_path("companies.json")}')
        """
    )


def _seed_tools(conn) -> None:
    if _populated(conn, "pwls_tools", 100):
        return
    path = _resolve_file("tools.json")
    if not os.path.exists(path):
        for row in FALLBACK_TOOLS:
            conn.execute(
                """
                INSERT OR REPLACE INTO pwls_tools (
                    tool_code, company_code, tool_group, marketing_name,
                    description, generic_type, logging_method
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                list(row),
            )
        return
    conn.execute(
        f"""
        INSERT OR REPLACE INTO pwls_tools (
            tool_code, company_code, tool_group, marketing_name,
            description, generic_type, logging_method
        )
        SELECT toolCode, companyCode, "group", marketingName,
               description, genericType, loggingMethod
        FROM read_json_auto('{_json_path("tools.json")}')
        """
    )


def _seed_curve_tool_map(conn) -> None:
    if _populated(conn, "pwls_curve_tool_map", 1000):
        return
    path = _resolve_file("curvesByTool.json")
    if not os.path.exists(path):
        for mnemonic, company_code, tool_code in FALLBACK_CURVE_TOOL_MAP:
            conn.execute(
                """
                INSERT INTO pwls_curve_tool_map (
                    mnemonic, mnemonic_norm, company_code, tool_code
                ) VALUES (?, ?, ?, ?)
                """,
                [mnemonic, _norm(mnemonic), company_code, tool_code],
            )
        return
    conn.execute(
        f"""
        INSERT INTO pwls_curve_tool_map (
            mnemonic, mnemonic_norm, company_code, tool_code
        )
        SELECT curveMnemonic,
               regexp_replace(lower(curveMnemonic), '[^a-z0-9]+', '', 'g'),
               companyCode,
               toolCode
        FROM read_json_auto('{_json_path("curvesByTool.json")}')
        """
    )


def _seed_curve_aliases(conn) -> None:
    if _populated(conn, "pwls_curve_aliases", 1000):
        return
    path = _resolve_file("curves.json")
    if not os.path.exists(path):
        for mnemonic, company_code, property_name, quantity_name, description in FALLBACK_CURVE_ALIASES:
            conn.execute(
                """
                INSERT INTO pwls_curve_aliases (
                    mnemonic, mnemonic_norm, company_code,
                    property_name, quantity_name, description
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                [mnemonic, _norm(mnemonic), company_code, property_name, quantity_name, description],
            )
        return
    conn.execute(
        f"""
        INSERT INTO pwls_curve_aliases (
            mnemonic, mnemonic_norm, company_code,
            property_name, quantity_name, description
        )
        SELECT mnemonic,
               regexp_replace(lower(mnemonic), '[^a-z0-9]+', '', 'g'),
               companyCode,
               property,
               quantity,
               description
        FROM read_json_auto('{_json_path("curves.json")}')
        """
    )


def _seed_properties(conn) -> None:
    if _populated(conn, "pwls_properties", 100):
        return
    path = _resolve_file("pwls_properties.json")
    if not os.path.exists(path):
        for row in FALLBACK_PROPERTIES:
            conn.execute(
                """
                INSERT OR REPLACE INTO pwls_properties (
                    property_id, property_name, quantity_type, base_unit,
                    description, parent_name, sort_order, is_abstract
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                list(row),
            )
        return
    conn.execute(
        f"""
        INSERT OR REPLACE INTO pwls_properties (
            property_id, property_name, quantity_type, base_unit,
            description, parent_name, sort_order, is_abstract
        )
        SELECT CAST(guid AS TEXT),
               name,
               quantity,
               NULL,
               description,
               parent,
               sortOrder,
               isAbstract
        FROM read_json_auto('{_json_path("pwls_properties.json")}')
        """
    )


def seed_pwls_catalog(conn) -> None:
    """Seed all bundled PWLS catalog slices."""
    _seed_companies(conn)
    _seed_tools(conn)
    _seed_curve_tool_map(conn)
    _seed_curve_aliases(conn)
    _seed_properties(conn)


# ------------------------------------------------------------------ internal

MEASUREMENT_PWLS_SEED = [
    ("gamma_ray", "gamma ray", "gAPI"),
    ("bulk_density", "bulk density", "g/cc"),
    ("density_correction", "density correction", "g/cc"),
    ("photoelectric_factor", "photoelectric factor", "b/e"),
    ("neutron_porosity", "neutron porosity", "v/v"),
    ("sonic_dt", "compressional slowness", "us/ft"),
    ("sonic_dts", "shear slowness", "us/ft"),
    ("resistivity_deep", "deep resistivity", "ohm.m"),
    ("resistivity_medium", "medium resistivity", "ohm.m"),
    ("resistivity_shallow", "shallow resistivity", "ohm.m"),
    ("spontaneous_potential", "spontaneous potential", "mV"),
    ("caliper", "caliper", "in"),
    ("bit_size", "bit size", "in"),
    ("temperature", "temperature", "degC"),
    ("vshale", "volume of shale", "v/v"),
    ("porosity", "porosity", "v/v"),
    ("effective_porosity", "effective porosity", "v/v"),
    ("water_saturation", "water saturation", "v/v"),
    ("klinkenberg_permeability", "klinkenberg permeability", "mD"),
    ("air_permeability", "air permeability", "mD"),
    ("brine_permeability", "brine permeability", "mD"),
    ("specific_permeability_to_brine", "specific permeability to brine", "mD"),
    ("co2_saturation", "co2 saturation", "fraction"),
    ("kr_co2", "relative permeability to co2", "fraction"),
    ("kr_brine", "relative permeability to brine", "fraction"),
    ("fractional_flow_co2", "fractional flow of co2", "fraction"),
    ("co2_recovery_pore_space", "co2 recovery pore space", "fraction"),
    ("co2_recovery_gip", "co2 recovery gas in place", "fraction"),
    ("injection_pressure", "injection pressure", "psia"),
    ("mercury_saturation", "mercury saturation", "fraction"),
    ("pore_throat_radius", "pore throat radius", "microns"),
    ("j_function", "j-function", "fraction"),
]

QUANTITY_UNITS_SEED = [
    ("api gamma ray", "gAPI", ["gapi", "api"], {"gapi": 1.0, "api": 1.0}),
    ("mass per volume", "g/cc", ["g/cc", "g/cm3", "kg/m3", "lb/ft3"], {"g/cc": 1.0, "g/cm3": 1.0, "kg/m3": 0.001, "lb/ft3": 0.0160185}),
    ("dimensionless", "fraction", ["fraction", "v/v", "%"], {"fraction": 1.0, "v/v": 1.0, "%": 0.01}),
    ("permeability", "mD", ["md", "millidarcy", "millidarcys"], {"md": 1.0, "millidarcy": 1.0, "millidarcys": 1.0}),
    ("time per length", "us/ft", ["us/ft", "us/m"], {"us/ft": 1.0, "us/m": 0.3048}),
    ("electric potential", "mV", ["mv"], {"mv": 1.0}),
    ("length", "m", ["m", "ft", "in", "cm", "microns"], {"m": 1.0, "ft": 0.3048, "in": 0.0254, "cm": 0.01, "microns": 1e-6}),
    ("temperature", "degC", ["degc", "c", "degf", "f"], {"degc": 1.0, "c": 1.0}),
    ("pressure", "psia", ["psia", "psi"], {"psia": 1.0, "psi": 1.0}),
    ("resistivity", "ohm.m", ["ohm.m", "ohm-m", "ohmm"], {"ohm.m": 1.0, "ohm-m": 1.0, "ohmm": 1.0}),
    ("photoelectricity", "b/e", ["b/e"], {"b/e": 1.0}),
    ("volume per volume", "v/v", ["v/v", "%", "fraction"], {"v/v": 1.0, "%": 0.01, "fraction": 1.0}),
]

CURVE_HEALTH_SEED = [
    ("gamma_ray", 70.0, 25, 0.0, 500.0),
    ("bulk_density", 70.0, 25, 1.0, 3.2),
    ("neutron_porosity", 70.0, 25, -0.15, 0.60),
    ("sonic_dt", 70.0, 25, 20.0, 300.0),
    ("resistivity_deep", 60.0, 20, 0.01, 50000.0),
    ("resistivity_medium", 60.0, 20, 0.01, 50000.0),
    ("resistivity_shallow", 60.0, 20, 0.01, 50000.0),
    ("caliper", 70.0, 20, 2.0, 30.0),
    ("temperature", 50.0, 10, -10.0, 250.0),
    ("porosity", 50.0, 5, 0.0, 0.40),
    ("effective_porosity", 50.0, 5, 0.0, 0.40),
    ("water_saturation", 50.0, 5, 0.0, 1.0),
    ("klinkenberg_permeability", 50.0, 5, 0.0, 100000.0),
    ("air_permeability", 50.0, 5, 0.0, 100000.0),
]

LAB_COLUMN_ALIAS_SEED = [
    ("Klinkenberg Permeability", "klinkenberg_permeability", "mD", "rca", None),
    ("Klinkenberg Perm", "klinkenberg_permeability", "mD", "rca", None),
    ("Kinf", "klinkenberg_permeability", "mD", "rca", None),
    ("Air Permeability", "air_permeability", "mD", "rca", None),
    ("Kair", "air_permeability", "mD", "rca", None),
    ("Brine Permeability", "brine_permeability", "mD", "rca", None),
    ("Kbrine", "brine_permeability", "mD", "rca", None),
    ("K_brine", "brine_permeability", "mD", "rca", None),
    ("Porosity", "porosity", "fraction", "rca", None),
    ("Porosity (He)", "porosity", "fraction", "rca", None),
    ("Grain Density", "grain_density", "g/cc", "rca", None),
    ("Sample Number", "sample_number", None, "rca", None),
    ("Sample Depth", "sample_depth", "m", "rca", None),
    ("Depth", "depth", "m", "rca", None),
    ("Net Confining Stress", "net_confining_stress", "psi", "rca", None),
    ("CO2 Saturation", "co2_saturation", "fraction", "scal_relperm", None),
    ("CO₂ Saturation", "co2_saturation", "fraction", "scal_relperm", None),
    ("Kr CO2", "kr_co2", "fraction", "scal_relperm", None),
    ("Kr Brine", "kr_brine", "fraction", "scal_relperm", None),
    ("Fractional Flow CO2", "fractional_flow_co2", "fraction", "scal_relperm", None),
    ("Specific Perm Brine", "specific_permeability_to_brine", "mD", "scal_relperm", None),
    ("Sp. Perm Brine, md", "specific_permeability_to_brine", "mD", "scal_relperm", None),
    ("Initial Brine Saturation", "brine_saturation", "fraction", "scal_relperm", None),
    ("Temperature", "temperature", "degC", "scal_relperm", None),
    ("Pore Pressure", "pore_pressure", "psi", "scal_relperm", None),
    ("Injection Pressure", "injection_pressure", "psia", "scal_curve", None),
    ("Mercury Saturation", "mercury_saturation", "fraction", "scal_curve", None),
    ("Equivalent Water Saturation", "equiv_water_saturation", "fraction", "scal_curve", None),
    ("Pore Throat Radius", "pore_throat_radius", "microns", "scal_curve", None),
    ("Normalized Pore Size Distribution", "normalized_pore_size_distribution", "fraction", "scal_curve", None),
    ("J Function", "j_function", "fraction", "scal_curve", None),
    ("J-Function", "j_function", "fraction", "scal_curve", None),
    ("Normalized Permeability Distribution", "normalized_permeability_distribution", "fraction", "scal_curve", None),
    ("Height Above FWL", "height_above_fwl", "m", "scal_curve", None),
]


def seed_internal_vocabulary(conn) -> None:
    """Seed the hand-curated internal measurement bridge + helpers."""
    if not _populated(conn, "measurement_pwls_map", 10):
        for internal_code, pwls_name, canonical_unit in MEASUREMENT_PWLS_SEED:
            guid_row = conn.execute(
                "SELECT property_id, description FROM pwls_properties WHERE LOWER(property_name) = LOWER(?) LIMIT 1",
                [pwls_name],
            ).fetchone()
            pwls_guid = guid_row[0] if guid_row else None
            desc = guid_row[1] if guid_row else None
            conn.execute(
                """
                INSERT OR REPLACE INTO measurement_pwls_map (
                    internal_code, pwls_name, pwls_guid, canonical_unit, source, description
                ) VALUES (?, ?, ?, ?, 'seed', ?)
                """,
                [internal_code, pwls_name, pwls_guid, canonical_unit, desc],
            )

    if not _populated(conn, "quantity_units", 5):
        for quantity_name, canonical_unit, legal_units, conversions in QUANTITY_UNITS_SEED:
            conn.execute(
                """
                INSERT OR REPLACE INTO quantity_units (
                    quantity_name, canonical_unit, legal_units_json, conversions_json
                ) VALUES (?, ?, ?, ?)
                """,
                [
                    quantity_name,
                    canonical_unit,
                    json.dumps(legal_units),
                    json.dumps({k.lower(): v for k, v in conversions.items()}),
                ],
            )

    if not _populated(conn, "curve_health_defaults", 5):
        for measurement, cov, nn, lo, hi in CURVE_HEALTH_SEED:
            conn.execute(
                """
                INSERT OR REPLACE INTO curve_health_defaults (
                    measurement, min_coverage_pct, min_non_null_count, min_value, max_value
                ) VALUES (?, ?, ?, ?, ?)
                """,
                [measurement, cov, nn, lo, hi],
            )

    if not _populated(conn, "lab_column_aliases", 10):
        for raw_name, measurement, unit, dataset_type, vendor in LAB_COLUMN_ALIAS_SEED:
            guid_row = conn.execute(
                "SELECT pwls_guid FROM measurement_pwls_map WHERE internal_code = ?",
                [measurement],
            ).fetchone()
            pwls_guid = guid_row[0] if guid_row else None
            conn.execute(
                """
                INSERT INTO lab_column_aliases (
                    id, raw_name, raw_name_norm, measurement, pwls_guid,
                    canonical_unit, lab_vendor, dataset_type, source,
                    confidence, uses_count
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'seed', 1.0, 1)
                """,
                [
                    str(uuid.uuid4()),
                    raw_name,
                    _norm(raw_name),
                    measurement,
                    pwls_guid,
                    unit,
                    vendor,
                    dataset_type,
                ],
            )
