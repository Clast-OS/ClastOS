"""Tests for measurement_resolver unresolved case."""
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


def test_unresolved_returns_zero_confidence(conn):
    hit = resolve_column(conn, "TOTALLY_UNKNOWN_COLUMN_123", dataset_type="rca")
    assert hit["measurement"] is None
    assert hit["confidence"] == 0.0
    assert hit["resolved_via"] == "unresolved"
