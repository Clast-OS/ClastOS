"""Tests for the Layer 2 measurement_resolver service.

These tests build a fresh in-memory DuckDB schema (so the seeders run)
and verify each step of the 5-step cascade against the seeded
lab_column_aliases / pwls_curve_aliases / pwls_properties data.
"""
from __future__ import annotations

import duckdb
import pytest

from database.schema import init_schema
from services.measurement_resolver import (
    learn_alias,
    norm,
    resolve_column,
    resolve_columns,
)


@pytest.fixture
def conn() -> duckdb.DuckDBPyConnection:
    c = duckdb.connect(":memory:")
    init_schema(c)
    return c


def test_norm_strips_punctuation_and_case():
    assert norm("Klinkenberg Perm (mD)") == "klinkenbergpermmd"
    assert norm("K_inf") == "kinf"
    assert norm("") == ""


def test_step1_exact_lab_alias(conn):
    hit = resolve_column(conn, "Klinkenberg Perm", dataset_type="rca")
    assert hit["measurement"] == "klinkenberg_permeability"
    assert hit["resolved_via"].startswith("exact:")
    assert hit["confidence"] == 1.0


def test_step2_normalised_lab_alias(conn):
    hit = resolve_column(conn, "Klinkenberg-Perm", dataset_type="rca")
    assert hit["measurement"] == "klinkenberg_permeability"
    assert hit["resolved_via"].startswith("norm:")
    assert hit["confidence"] == 0.95


def test_step3_pwls_bridge(conn):
    hit = resolve_column(conn, "RHOZ", dataset_type="las")
    assert hit["resolved_via"] in {"pwls_bridge", "pwls_unmapped"}
    assert hit["pwls_guid"] is not None


def test_step4_token_guess(conn):
    hit = resolve_column(conn, "Mercury Saturation Fraction", dataset_type="scal_curve")
    assert hit["resolved_via"] in {"token_guess", "token_pwls_unmapped", "exact:seed", "norm:seed"}


def test_unresolved_returns_zero_confidence(conn):
    hit = resolve_column(conn, "TOTALLY_UNKNOWN_COLUMN_123", dataset_type="rca")
    assert hit["measurement"] is None
    assert hit["confidence"] == 0.0
    assert hit["resolved_via"] == "unresolved"


def test_batch_wrapper_preserves_order(conn):
    hits = resolve_columns(conn, ["Kinf", "Porosity", "Nope"], dataset_type="rca")
    assert [h["source_column"] for h in hits] == ["Kinf", "Porosity", "Nope"]
    assert hits[0]["measurement"] == "klinkenberg_permeability"
    assert hits[1]["measurement"] == "porosity"
    assert hits[2]["measurement"] is None


def test_learn_alias_roundtrip(conn):
    first = resolve_column(conn, "My Custom Kb", dataset_type="rca")
    assert first["measurement"] is None

    result = learn_alias(
        conn,
        "My Custom Kb",
        "brine_permeability",
        dataset_type="rca",
        added_by="pytest",
    )
    assert result["status"] == "inserted"

    second = resolve_column(conn, "My Custom Kb", dataset_type="rca")
    assert second["measurement"] == "brine_permeability"
    assert second["resolved_via"] in {"exact:learned", "exact:user_correction", "exact:seed"}
