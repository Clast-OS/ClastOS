"""Tests for measurement_resolver step 1 (exact lab alias)."""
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


def test_step1_exact_lab_alias(conn):
    hit = resolve_column(conn, "Klinkenberg Perm", dataset_type="rca")
    assert hit["measurement"] == "klinkenberg_permeability"
    assert hit["resolved_via"].startswith("exact:")
    assert hit["confidence"] == 1.0
