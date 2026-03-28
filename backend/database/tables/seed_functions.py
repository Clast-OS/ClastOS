"""Seed data insertion functions."""
import uuid
from datetime import datetime
from .seed_data import DISPLAY_DEFAULTS_SEED, CRITICAL_ALIASES


def seed_null_values(conn):
    """Seed built-in null value registry."""
    builtin_nulls = [
        (-9999.25, "LAS standard", "builtin", "high"),
        (-9999, "Truncated LAS null", "builtin", "high"),
        (-999.25, "Service company alt", "builtin", "medium"),
        (-999, "Short null", "builtin", "medium"),
        (-32768, "Legacy integer null", "builtin", "medium"),
        (9999, "Positive null", "builtin", "low"),
        (999, "Short positive null", "builtin", "low"),
        (1e30, "Scientific null", "builtin", "medium"),
        (-1e30, "Negative sci null", "builtin", "medium"),
    ]

    for val, label, source, conf in builtin_nulls:
        exists = conn.execute(
            "SELECT 1 FROM null_value_registry WHERE value = ? AND label = ?",
            [val, label],
        ).fetchone()
        if not exists:
            conn.execute(
                """
                INSERT INTO null_value_registry (registry_id, value, label, source, confidence)
                VALUES (?, ?, ?, ?, ?)
            """,
                [str(uuid.uuid4()), val, label, source, conf],
            )


def seed_curve_ranges(conn):
    """Seed built-in curve type ranges."""
    builtin_ranges = [
        ("GR", 0, 500, 0, 200, "gAPI"),
        ("RHOB", 1.0, 3.5, 1.8, 3.0, "g/cm3"),
        ("NPHI", -0.15, 1.0, -0.05, 0.45, "v/v"),
        ("RT", 0.01, 1e5, 0.1, 1000, "ohm.m"),
        ("DT", 40, 240, 50, 140, "us/ft"),
        ("CALI", 4, 30, 6, 16, "in"),
        ("PE", 0, 20, 1, 8, "b/e"),
    ]

    for ctype, min_p, max_p, min_t, max_t, unit in builtin_ranges:
        exists = conn.execute(
            "SELECT 1 FROM curve_type_ranges WHERE curve_type = ?", [ctype]
        ).fetchone()
        if not exists:
            conn.execute(
                """
                INSERT INTO curve_type_ranges (curve_type, min_physical, max_physical, min_typical, max_typical, unit)
                VALUES (?, ?, ?, ?, ?, ?)
            """,
                [ctype, min_p, max_p, min_t, max_t, unit],
            )


def seed_display_defaults(conn):
    """Seed curve display defaults and PWLS properties."""
    for row in DISPLAY_DEFAULTS_SEED:
        conn.execute(
            """
            INSERT OR IGNORE INTO curve_display_defaults (
                quantity_type, display_name, color_hex, scale_min, scale_max,
                scale_type, scale_reversed, track_width, overlay_group,
                unit_preferred, palette_json, description
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
            list(row),
        )

        conn.execute(
            """
            INSERT OR IGNORE INTO pwls_properties (
                property_id, property_name, quantity_type, base_unit, description, last_synced
            )
            VALUES (?, ?, ?, ?, ?, ?)
        """,
            [
                row[0],
                row[1],
                row[0],
                row[9],
                row[11],
                datetime.utcnow(),
            ],
        )


def seed_critical_aliases(conn):
    """Seed critical curve aliases."""
    for mnemonic, pwls_property_id, quantity_type in CRITICAL_ALIASES:
        alias_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"clastos:alias:{mnemonic}"))
        conn.execute(
            """
            INSERT OR IGNORE INTO aliases (
                alias_id, original_name, mnemonic, standard_mnemonic, pwls_property_id,
                pwls_tool_class, quantity_type, confidence, source, added_by, added_date, notes
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 'high', 'pwls', 'SYSTEM', ?, ?)
        """,
            [
                alias_id,
                mnemonic,
                mnemonic,
                mnemonic,
                pwls_property_id,
                quantity_type,
                quantity_type,
                datetime.utcnow(),
                "Critical display-default alias bootstrap",
            ],
        )
