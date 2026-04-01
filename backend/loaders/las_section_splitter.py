"""Split LAS file content into named sections."""
from typing import Dict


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
