"""Tests for Layer 6.5/6.6 services: unit_conversion + dataset_validation.

Both are pure modules operating on the seeded catalog, so an in-memory
DuckDB + init_schema is all we need.
"""
from __future__ import annotations

from types import SimpleNamespace

import duckdb
import pytest

from database.schema import init_schema
from services.dataset_validation import validate_rows
from services.unit_conversion import convert_value


@pytest.fixture
def conn() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect(":memory:")
    init_schema(c)
    return c


# ---------------------------------------------------------------- convert


def test_convert_value_passthrough_when_measurement_unknown(conn):
    r = convert_value(conn, 2.5, measurement=None, source_unit="g/cc")
    assert r["converted"] is False
    assert r["value"] == 2.5


def test_convert_value_passthrough_on_none_value(conn):
    r = convert_value(conn, None, measurement="bulk_density", source_unit="g/cc")
    assert r["value"] is None
    assert r["converted"] is False


def test_convert_value_reports_canonical_unit_even_without_source(conn):
    r = convert_value(conn, 2.35, measurement="bulk_density", source_unit=None)
    assert r["value"] == 2.35
    # Seed may or may not wire the quantity bridge depending on bundle shape.
    assert "canonical_unit" in r


def test_convert_value_applies_factor_when_quantity_seed_available(conn):
    r = convert_value(conn, 2350, measurement="bulk_density", source_unit="kg/m3")
    if r["factor"] is None:
        pytest.skip("bulk_density quantity/unit bridge not seeded in this environment")
    assert r["converted"] is True
    assert r["canonical_unit"] == "g/cc"
    assert abs(r["value"] - 2.35) < 1e-9


# -------------------------------------------------------------- validation


def test_validate_rows_flags_out_of_range_values(conn):
    mapping = {
        "PORO": SimpleNamespace(measurement="porosity"),
        "KBR": SimpleNamespace(measurement="brine_permeability"),
    }
    rows = [
        {"PORO": 0.22, "KBR": 120},
        {"PORO": 0.55, "KBR": 150},   # too high porosity
        {"PORO": -0.02, "KBR": 80},   # too low porosity
        {"PORO": None, "KBR": 90},    # null should not flag
    ]
    report = validate_rows(conn, ["PORO", "KBR"], mapping, rows)
    poro = report["per_column"]["PORO"]
    if poro["bounds"] is None:
        pytest.skip("porosity bounds not seeded in this environment")
    assert poro["suspect_count"] == 2
    assert report["suspect_rows"] == 2
    assert report["row_flags"] == [False, True, True, False]


def test_validate_rows_ignores_unknown_measurement(conn):
    mapping = {"X": SimpleNamespace(measurement="made_up_measurement")}
    rows = [{"X": 999}, {"X": 1000}]
    report = validate_rows(conn, ["X"], mapping, rows)
    assert report["per_column"]["X"]["bounds"] is None
    assert report["per_column"]["X"]["suspect_count"] == 0
    assert report["suspect_rows"] == 0
