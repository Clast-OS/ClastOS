"""Parse the LAS ~A (ASCII data) section."""
from typing import List


def parse_ascii_section(section: str, wrap: bool, expected_cols: int) -> List[List[float]]:
    """Parse ~A section into rows of float values."""
    all_values = []
    for line in section.splitlines():
        if not line or line.strip().startswith('#'):
            continue
        for p in line.split():
            try:
                all_values.append(float(p))
            except ValueError:
                all_values.append(float('nan'))
    rows = []
    for i in range(0, len(all_values), expected_cols):
        row = all_values[i:i + expected_cols]
        if len(row) == expected_cols:
            rows.append(list(row))
    return rows
