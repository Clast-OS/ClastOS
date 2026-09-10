"""Seed display defaults and PWLS properties."""
from datetime import datetime, timezone
from .seed_data import DISPLAY_DEFAULTS_SEED


def seed_display_defaults(conn):
    for row in DISPLAY_DEFAULTS_SEED:
        conn.execute("INSERT OR IGNORE INTO curve_display_defaults (quantity_type, display_name, color_hex, scale_min, scale_max, scale_type, scale_reversed, track_width, overlay_group, unit_preferred, palette_json, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", list(row))
        conn.execute("INSERT OR IGNORE INTO pwls_properties (property_id, property_name, quantity_type, base_unit, description, last_synced) VALUES (?, ?, ?, ?, ?, ?)", [row[0], row[1], row[0], row[9], row[11], datetime.now(timezone.utc)])
