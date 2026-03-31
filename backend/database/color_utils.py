"""Color utilities — palette picking and blending."""
from __future__ import annotations
from typing import List


def pick_color_avoiding(palette: List[str], existing: List[str]) -> str:
    """Pick the first palette color not already used on the track."""
    existing_upper = [color.upper() for color in existing]
    for color in palette:
        if color.upper() not in existing_upper:
            return color
    return _blend_with_background(palette[0], 0.6)


def _blend_with_background(hex_color: str, opacity: float, bg: str = "#0F1117") -> str:
    """Simulate opacity by blending hex_color over bg at given opacity."""
    def parse(color: str) -> tuple[int, int, int]:
        value = color.lstrip("#")
        return int(value[0:2], 16), int(value[2:4], 16), int(value[4:6], 16)
    r1, g1, b1 = parse(hex_color)
    r2, g2, b2 = parse(bg)
    r = int(r1 * opacity + r2 * (1 - opacity))
    g = int(g1 * opacity + g2 * (1 - opacity))
    b = int(b1 * opacity + b2 * (1 - opacity))
    return f"#{r:02X}{g:02X}{b:02X}"


def clean_scale_value(value) -> float | None:
    """Round scale value or return None."""
    if value is None:
        return None
    return round(float(value), 6)
