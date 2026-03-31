"""LAS file section parsing — splitting and header extraction."""
import re
from typing import Dict, Any, List, Optional, Tuple


def split_sections(content: str) -> Dict[str, str]:
    """Split LAS content into named sections."""
    sections = {}
    current_section = None
    current_content = []
    for line in content.splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('~'):
            if current_section:
                sections[current_section] = "\n".join(current_content)
            raw_name = line[1:].split()[0].upper()
            if raw_name.startswith('V'):
                current_section = 'VERSION'
            elif raw_name.startswith('W'):
                current_section = 'WELL'
            elif raw_name.startswith('C'):
                current_section = 'CURVE'
            elif raw_name.startswith('P'):
                current_section = 'PARAMETER'
            elif raw_name.startswith('O'):
                current_section = 'OTHER'
            elif raw_name.startswith('A'):
                current_section = 'ASCII'
            else:
                current_section = raw_name
            current_content = []
        elif current_section:
            current_content.append(line)
    if current_section:
        sections[current_section] = "\n".join(current_content)
    return sections


def parse_header_line(line: str) -> Optional[Tuple[str, str, str, str]]:
    """Parse a LAS header line into (mnemonic, unit, value, description)."""
    if not line or line.startswith('#') or line.startswith('~'):
        return None
    try:
        if ':' not in line:
            return None
        head_part, desc = line.split(':', 1)
        desc = desc.strip()
        if '.' not in head_part:
            return None
        dot_idx = head_part.find('.')
        mnem = head_part[:dot_idx].strip().upper()
        rest = head_part[dot_idx + 1:]
        if rest and rest[0].isspace():
            unit = ""
            val = rest.strip()
        else:
            parts = rest.split(None, 1)
            if len(parts) == 2:
                unit = parts[0].strip()
                val = parts[1].strip()
            elif len(parts) == 1:
                if re.match(r'^-?[\d\.]+$', parts[0]):
                    unit = ""
                    val = parts[0].strip()
                else:
                    unit = parts[0].strip()
                    val = ""
            else:
                unit = ""
                val = ""
        return (mnem, unit, val, desc)
    except Exception:
        return None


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


def parse_ascii_section(section: str, wrap: bool, expected_cols: int) -> List[List[float]]:
    """Parse ~A section into rows of float values."""
    rows = []
    all_values = []
    for line in section.splitlines():
        if not line or line.strip().startswith('#'):
            continue
        parts = line.split()
        for p in parts:
            try:
                all_values.append(float(p))
            except ValueError:
                all_values.append(float('nan'))
    for i in range(0, len(all_values), expected_cols):
        row = all_values[i:i + expected_cols]
        if len(row) == expected_cols:
            rows.append(list(row))
    return rows
