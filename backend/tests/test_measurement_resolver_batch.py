"""Tests for measurement_resolver batch wrapper and learn_alias."""
from __future__ import annotations

import duckdb
import pytest

from database.schema import init_schema
from services.measurement_resolver import learn_alias, norm, resolve_columns


@pytest.fixture
def conn() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect(":memory:")
    init_schema(c)
    return c


def test_norm_strips_punctuation_and_case():
    assert norm("Klinkenberg Perm (mD)") == "klinkenbergpermmd"
    assert norm("K_inf") == "kinf"
    assert norm("") == ""


def test_batch_wrapper_preserves_order(conn):
    hits = resolve_columns(conn, ["Kinf", "Porosity", "Nope"], dataset_type="rca")
    assert [h["source_column"] for h in hits] == ["Kinf", "Porosity", "Nope"]
    assert hits[0]["measurement"] == "klinkenberg_permeability"
    assert hits[1]["measurement"] == "porosity"
    assert hits[2]["measurement"] is None


def test_learn_alias_roundtrip(conn):
    first = resolve_columns(conn, ["My Custom Kb"], dataset_type="rca")[0]
    assert first["measurement"] is None

    result = learn_alias(
        conn,
        "My Custom Kb",
        "brine_permeability",
        dataset_type="rca",
        added_by="pytest",
    )
    assert result["status"] == "inserted"

    second = resolve_columns(conn, ["My Custom Kb"], dataset_type="rca")[0]
    assert second["measurement"] == "brine_permeability"
    assert second["resolved_via"] in {"exact:learned", "exact:user_correction", "exact:seed"}
