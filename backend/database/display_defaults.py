"""Display defaults lookup for curves."""
from __future__ import annotations
import json
from typing import Any, Dict, List, Optional
from database.color_utils import pick_color_avoiding, clean_scale_value


def get_display_defaults(
    conn,
    curve_name: str,
    existing_track_colors: Optional[List[str]] = None,
    measurement: Optional[str] = None,
) -> Dict[str, Any]:
    """Returns complete display config for a curve.

    Resolution order: the curve's measurement identity (a PWLS property id,
    e.g. 'compressional_slowness') when available, then name aliasing. This
    way computed curves (DT_PRED) share the display limits of the variable
    they derive from (DT) instead of falling back to generic defaults.
    """
    existing_track_colors = existing_track_colors or []

    quantity_type = None
    pwls_property_id = None
    if measurement:
        identity_row = conn.execute(
            """
            SELECT property_id, quantity_type FROM pwls_properties
            WHERE property_id = ? OR property_name = ?
            LIMIT 1
            """,
            [measurement, measurement],
        ).fetchone()
        if identity_row:
            pwls_property_id = identity_row[0]
            quantity_type = identity_row[1]

    if quantity_type is None:
        alias_row = conn.execute(
            """
            SELECT a.pwls_property_id, COALESCE(a.quantity_type, pp.quantity_type)
            FROM aliases a
            LEFT JOIN pwls_properties pp ON pp.property_id = a.pwls_property_id
            WHERE UPPER(COALESCE(a.mnemonic, a.original_name)) = UPPER(?)
            AND a.source IN ('pwls', 'user_defined', 'file_declared', 'community')
            LIMIT 1
            """,
            [curve_name],
        ).fetchone()
        if alias_row:
            pwls_property_id = alias_row[0]
            quantity_type = alias_row[1]

    defaults = None
    if quantity_type:
        defaults = conn.execute(
            """
            SELECT color_hex, scale_min, scale_max, scale_type,
                   scale_reversed, track_width, overlay_group,
                   display_name, palette_json
            FROM curve_display_defaults
            WHERE quantity_type = ?
            """,
            [quantity_type],
        ).fetchone()

    if not defaults:
        generic_palette = ["#6B7280", "#9CA3AF", "#D1D5DB"]
        return {
            "color_hex": pick_color_avoiding(generic_palette, existing_track_colors),
            "scale_min": None, "scale_max": None,
            "scale_type": "linear", "scale_reversed": False,
            "track_width": 3, "overlay_group": None,
            "display_name": curve_name,
            "pwls_property_id": pwls_property_id,
            "quantity_type": quantity_type,
            "palette": generic_palette,
        }

    palette = json.loads(defaults[8]) if defaults[8] else [defaults[0]]
    chosen_color = pick_color_avoiding(palette, existing_track_colors)

    return {
        "color_hex": chosen_color,
        "scale_min": clean_scale_value(defaults[1]),
        "scale_max": clean_scale_value(defaults[2]),
        "scale_type": defaults[3],
        "scale_reversed": bool(defaults[4]),
        "track_width": int(defaults[5]),
        "overlay_group": defaults[6],
        "display_name": defaults[7],
        "pwls_property_id": pwls_property_id,
        "quantity_type": quantity_type,
        "palette": palette,
    }
