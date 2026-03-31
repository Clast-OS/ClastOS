"""Auto-layout for well curves."""
from __future__ import annotations
from typing import Any, Dict, List
from database.display_defaults import get_display_defaults

PANEL_ORDER = ["gamma_ray", "density_neutron", "resistivity", "sonic", "caliper", "sp", "other"]
PANEL_NAMES = {"gamma_ray": "Gamma Ray", "density_neutron": "Density/Neutron", "resistivity": "Resistivity", "sonic": "Sonic", "caliper": "Caliper", "sp": "SP", "other": "Other"}


def get_auto_layout(conn, well_id: str) -> Dict[str, Any]:
    """Returns recommended panel layout for a well."""
    rows = conn.execute("SELECT c.curve_id, c.curve_name, c.unit, c.depth_from, c.depth_to, c.point_count FROM curves c JOIN datasets d ON d.dataset_id = c.dataset_id WHERE d.well_id = ? AND c.point_count > 0 AND c.is_active = TRUE AND d.is_active = TRUE AND UPPER(c.curve_name) != 'DEPT' ORDER BY c.curve_name", [well_id]).fetchall()
    groups: Dict[str, List[Dict[str, Any]]] = {}
    unassigned: List[Dict[str, Any]] = []
    for row in rows:
        curve_name = row[1]
        dd = get_display_defaults(conn, curve_name)
        target_group = dd["overlay_group"]
        if target_group:
            existing_group_colors = [curve["color_hex"] for curve in groups.get(target_group, [])]
            dd = get_display_defaults(conn, curve_name, existing_group_colors)
        curve = {"curve_id": row[0], "curve_name": curve_name, "unit": row[2], "depth_from": float(row[3]), "depth_to": float(row[4]), "point_count": int(row[5]), "pwls_property_id": dd["pwls_property_id"], "quantity_type": dd["quantity_type"], "color_hex": dd["color_hex"], "scale_min": dd["scale_min"], "scale_max": dd["scale_max"], "scale_type": dd["scale_type"], "scale_reversed": dd["scale_reversed"], "track_width": dd["track_width"], "overlay_group": dd["overlay_group"], "display_name": dd["display_name"], "palette": dd["palette"]}
        if target_group:
            groups.setdefault(target_group, []).append(curve)
        else:
            unassigned.append(curve)
    panels: List[Dict[str, Any]] = []
    used_groups = set()
    if "caliper" in groups and "sp" in groups:
        panels.append({"panel_name": "Caliper / SP", "overlay_group": "caliper_sp", "tracks": groups["caliper"] + groups["sp"]})
        used_groups.update({"caliper", "sp"})
    for group_key in PANEL_ORDER:
        if group_key in used_groups or group_key not in groups:
            continue
        panels.append({"panel_name": PANEL_NAMES.get(group_key, group_key.replace("_", " ").title()), "overlay_group": group_key, "tracks": groups[group_key]})
        used_groups.add(group_key)
    for group_key, curves in groups.items():
        if group_key in used_groups:
            continue
        panels.append({"panel_name": group_key.replace("_", " ").title(), "overlay_group": group_key, "tracks": curves})
    return {"well_id": well_id, "panels": panels, "unassigned": unassigned}
