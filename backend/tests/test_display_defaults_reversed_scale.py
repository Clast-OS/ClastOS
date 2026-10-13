"""NPHI reversed display scale (Product Bible D-120, gap D-196).

Locks down that the neutron seed carries the reversed convention
(0.45 to -0.15, reversed), that RHOB stays 1.95-2.95 unreversed, and that
the migration heals legacy forward-scale rows without touching
operator-customized scales.
"""
import duckdb
import pytest

from database.display_defaults import get_display_defaults
from database.schema import init_schema
from services.migration import run_migration


def _seeded_conn():
    conn = duckdb.connect(":memory:")
    init_schema(conn, lightweight=True)
    return conn


def _defaults_row(conn, quantity_type):
    return conn.execute(
        "SELECT scale_min, scale_max, scale_reversed FROM curve_display_defaults"
        " WHERE quantity_type = ?",
        [quantity_type],
    ).fetchone()


def test_neutron_seed_is_reversed_per_d120():
    conn = _seeded_conn()
    try:
        scale_min, scale_max, reversed_flag = _defaults_row(conn, "neutron_porosity")
        assert (scale_min, scale_max) == pytest.approx((0.45, -0.15))
        assert bool(reversed_flag) is True
    finally:
        conn.close()


def test_rhob_scale_is_unreversed():
    conn = _seeded_conn()
    try:
        scale_min, scale_max, reversed_flag = _defaults_row(conn, "bulk_density")
        assert (scale_min, scale_max) == pytest.approx((1.95, 2.95))
        assert bool(reversed_flag) is False
    finally:
        conn.close()


def test_sonic_dt_seed_is_reversed():
    conn = _seeded_conn()
    try:
        scale_min, scale_max, reversed_flag = _defaults_row(conn, "compressional_slowness")
        assert (scale_min, scale_max) == pytest.approx((140, 40))
        assert bool(reversed_flag) is True
    finally:
        conn.close()


def test_nphi_display_defaults_resolve_reversed():
    conn = _seeded_conn()
    try:
        dd = get_display_defaults(conn, "NPHI")
        assert (dd["scale_min"], dd["scale_max"]) == pytest.approx((0.45, -0.15))
        assert dd["scale_reversed"] is True
    finally:
        conn.close()


def test_migration_backfills_legacy_forward_neutron():
    conn = _seeded_conn()
    try:
        # Simulate a pre-D-196 database still carrying the forward scale.
        conn.execute(
            "UPDATE curve_display_defaults SET scale_min = -0.15, scale_max = 0.45,"
            " scale_reversed = FALSE WHERE quantity_type = 'neutron_porosity'"
        )
        run_migration(conn)
        scale_min, scale_max, reversed_flag = _defaults_row(conn, "neutron_porosity")
        assert (scale_min, scale_max) == pytest.approx((0.45, -0.15))
        assert bool(reversed_flag) is True
        # Idempotent: a second run changes nothing.
        run_migration(conn)
        assert _defaults_row(conn, "neutron_porosity")[0] == pytest.approx(0.45)
    finally:
        conn.close()


def test_migration_leaves_customized_neutron_scale_alone():
    conn = _seeded_conn()
    try:
        conn.execute(
            "UPDATE curve_display_defaults SET scale_min = 0.5, scale_max = -0.2"
            " WHERE quantity_type = 'neutron_porosity'"
        )
        run_migration(conn)
        scale_min, scale_max, _ = _defaults_row(conn, "neutron_porosity")
        assert (scale_min, scale_max) == pytest.approx((0.5, -0.2))
    finally:
        conn.close()
