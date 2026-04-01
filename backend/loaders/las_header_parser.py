"""Parse LAS header sections (VERSION, WELL, CURVE)."""
from typing import Dict, Any, List, Tuple
from loaders.las_header_utils import parse_header_line


def parse_version_section(section: str) -> Tuple[str, bool]:
    """Parse ~V section into (version, wrap)."""
    version = "2.0"
    wrap = False
    for line in section.splitlines():
        item = parse_header_line(line)
        if item:
            mnem, unit, val, desc = item
            if mnem == 'VERS':
                version = val
            if mnem == 'WRAP':
                wrap = 'YES' in val.upper()
    return version, wrap


def parse_well_section(section: str) -> Dict[str, Any]:
    """Parse ~W section into metadata dict."""
    metadata = {}
    for line in section.splitlines():
        item = parse_header_line(line)
        if item:
            mnem, unit, val, desc = item
            if mnem in ['STRT', 'STOP', 'STEP', 'NULL']:
                try:
                    metadata[mnem] = float(val)
                except ValueError:
                    metadata[mnem] = val
            else:
                metadata[mnem] = val
            if unit:
                metadata[f"{mnem}_UNIT"] = unit
    return metadata


def parse_curve_section(section: str, alias_map: Dict[str, Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Parse ~C section into curve definitions."""
    curves = []
    for line in section.splitlines():
        item = parse_header_line(line)
        if item:
            mnem_orig, unit, api, desc = item
            standard = alias_map.get(mnem_orig, {"mnemonic": mnem_orig, "id": None, "class": None})
            curves.append({
                "mnemonic_original": mnem_orig,
                "mnemonic_standard": standard["mnemonic"],
                "pwls_property_id": standard["id"],
                "pwls_tool_class": standard["class"],
                "unit_original": unit,
                "description": desc,
            })
    return curves
