"""Parse a single LAS header line into its components."""
import re
from typing import Optional, Tuple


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
