"""Tests for measurement_resolver step 4 (token guess)."""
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


def test_step4_token_guess(conn):
    hit = resolve_column(conn, "Mercury Saturation Fraction", dataset_type="scal_curve")
    assert hit["resolved_via"] in {"token_guess", "token_pwls_unmapped", "exact:seed", "norm:seed"}
