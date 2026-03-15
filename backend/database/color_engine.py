from __future__ import annotations

import json
from typing import Any, Dict, List, Optional


def _clean_scale_value(value: Optional[float]) -> Optional[float]:
    if value is None:
        return None
    return round(float(value), 6)


def get_display_defaults(
    conn,
    curve_name: str,
    existing_track_colors: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """
    Returns complete display config for a curve name.

    existing_track_colors: hex colors already used on the target track.
    If provided, selects a palette color that avoids duplication.
    """
    existing_track_colors = existing_track_colors or []

    alias_row = conn.execute(
        """
        SELECT
            a.pwls_property_id,
            COALESCE(a.quantity_type, pp.quantity_type)
        FROM aliases a
        LEFT JOIN pwls_properties pp ON pp.property_id = a.pwls_property_id
        WHERE UPPER(COALESCE(a.mnemonic, a.original_name)) = UPPER(?)
        AND a.source IN ('pwls', 'user_defined', 'file_declared', 'community')
        LIMIT 1
        """,
        [curve_name],
    ).fetchone()

    quantity_type = None
    pwls_property_id = None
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
            "color_hex": _pick_color_avoiding(generic_palette, existing_track_colors),
            "scale_min": None,
            "scale_max": None,
            "scale_type": "linear",
            "scale_reversed": False,
            "track_width": 3,
            "overlay_group": None,
            "display_name": curve_name,
            "pwls_property_id": pwls_property_id,
            "quantity_type": quantity_type,
            "palette": generic_palette,
        }

    palette = json.loads(defaults[8]) if defaults[8] else [defaults[0]]
    chosen_color = _pick_color_avoiding(palette, existing_track_colors)

    return {
        "color_hex": chosen_color,
        "scale_min": _clean_scale_value(defaults[1]),
        "scale_max": _clean_scale_value(defaults[2]),
        "scale_type": defaults[3],
        "scale_reversed": bool(defaults[4]),
        "track_width": int(defaults[5]),
        "overlay_group": defaults[6],
        "display_name": defaults[7],
        "pwls_property_id": pwls_property_id,
        "quantity_type": quantity_type,
        "palette": palette,
    }


def _pick_color_avoiding(palette: List[str], existing: List[str]) -> str:
    """
    Pick the first palette color not already used on the track.
    If all palette colors are used, return the first blended with the
    background at 60% opacity.
    """
    existing_upper = [color.upper() for color in existing]

    for color in palette:
        if color.upper() not in existing_upper:
            return color

    return _blend_with_background(palette[0], 0.6)


def _blend_with_background(
    hex_color: str,
    opacity: float,
    bg: str = "#0F1117",
) -> str:
    """
    Simulate opacity by blending hex_color over bg at given opacity.
    Returns a solid color for canvas rendering.
    """

    def parse(color: str) -> tuple[int, int, int]:
        value = color.lstrip("#")
        return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)

    r1, g1, b1 = parse(hex_color)
    r2, g2, b2 = parse(bg)

    r = int(r1 * opacity + r2 * (1 - opacity))
    g = int(g1 * opacity + g2 * (1 - opacity))
    b = int(b1 * opacity + b2 * (1 - opacity))

    return f"#{r:02X}{g:02X}{b:02X}"


def get_auto_layout(conn, well_id: str) -> Dict[str, Any]:
    """
    Returns recommended panel layout for a well.
    Groups curves by overlay_group.
    """
    panel_order = [
        "gamma_ray",
        "density_neutron",
        "resistivity",
        "sonic",
        "caliper",
        "sp",
        "other",
    ]
    panel_names = {
        "gamma_ray": "Gamma Ray",
        "density_neutron": "Density/Neutron",
        "resistivity": "Resistivity",
        "sonic": "Sonic",
        "caliper": "Caliper",
        "sp": "SP",
        "other": "Other",
    }

    rows = conn.execute(
        """
        SELECT
            c.curve_id,
            c.curve_name,
            c.unit,
            c.depth_from,
            c.depth_to,
            c.point_count
        FROM curves c
        JOIN datasets d ON d.dataset_id = c.dataset_id
        WHERE d.well_id = ?
        AND c.point_count > 0
        AND c.is_active = TRUE
        AND d.is_active = TRUE
        AND UPPER(c.curve_name) != 'DEPT'
        ORDER BY c.curve_name
        """,
        [well_id],
    ).fetchall()

    groups: Dict[str, List[Dict[str, Any]]] = {}
    unassigned: List[Dict[str, Any]] = []

    for row in rows:
        curve_name = row[1]
        display_defaults = get_display_defaults(conn, curve_name)
        target_group = display_defaults["overlay_group"]
        if target_group:
            existing_group_colors = [curve["color_hex"] for curve in groups.get(target_group, [])]
            display_defaults = get_display_defaults(conn, curve_name, existing_group_colors)

        curve = {
            "curve_id": row[0],
            "curve_name": curve_name,
            "unit": row[2],
            "depth_from": float(row[3]),
            "depth_to": float(row[4]),
            "point_count": int(row[5]),
            "pwls_property_id": display_defaults["pwls_property_id"],
            "quantity_type": display_defaults["quantity_type"],
            "color_hex": display_defaults["color_hex"],
            "scale_min": display_defaults["scale_min"],
            "scale_max": display_defaults["scale_max"],
            "scale_type": display_defaults["scale_type"],
            "scale_reversed": display_defaults["scale_reversed"],
            "track_width": display_defaults["track_width"],
            "overlay_group": display_defaults["overlay_group"],
            "display_name": display_defaults["display_name"],
            "palette": display_defaults["palette"],
        }

        if target_group:
            groups.setdefault(target_group, []).append(curve)
        else:
            unassigned.append(curve)

    panels: List[Dict[str, Any]] = []
    used_groups = set()

    if "caliper" in groups and "sp" in groups:
        panels_to_merge = groups["caliper"] + groups["sp"]
        panels.append({
            "panel_name": "Caliper / SP",
            "overlay_group": "caliper_sp",
            "tracks": panels_to_merge,
        })
        used_groups.update({"caliper", "sp"})

    for group_key in panel_order:
        if group_key in used_groups or group_key not in groups:
            continue
        panels.append({
            "panel_name": panel_names.get(group_key, group_key.replace("_", " ").title()),
            "overlay_group": group_key,
            "tracks": groups[group_key],
        })
        used_groups.add(group_key)

    for group_key, curves in groups.items():
        if group_key in used_groups:
            continue
        panels.append({
            "panel_name": group_key.replace("_", " ").title(),
            "overlay_group": group_key,
            "tracks": curves,
        })

    return {
        "well_id": well_id,
        "panels": panels,
        "unassigned": unassigned,
    }
