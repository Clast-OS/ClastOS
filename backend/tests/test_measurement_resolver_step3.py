"""Tests for measurement_resolver step 3 (PWLS bridge)."""
from __future__ import annotations

import duckdb
import pytest

from database.schema import init_schema
from services.measurement_resolver import resolve_column


@pytest.fixture
def conn() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect(":memory:")
    init_schema(c)
    return c


def test_step3_pwls_bridge(conn):
    hit = resolve_column(conn, "RHOZ", dataset_type="las")
    assert hit["resolved_via"] in {"pwls_bridge", "pwls_unmapped"}
    assert hit["pwls_guid"] is not None


def test_reviewed_pwls_property_alias(conn):
    hit = resolve_column(conn, "BPHI", dataset_type="las")
    assert hit["resolved_via"] == "reviewed_pwls_property_alias"
    assert hit["measurement"] == "neutron_porosity"
