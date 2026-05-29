"""Seed bundled PWLS catalog slices."""
from __future__ import annotations

from .seed_companies import seed_companies
from .seed_curve_aliases import seed_curve_aliases
from .seed_curve_tool_map import seed_curve_tool_map
from .seed_properties import seed_properties
from .seed_tools import seed_tools


def seed_pwls_catalog(conn) -> None:
    seed_companies(conn)
    seed_tools(conn)
    seed_curve_tool_map(conn)
    seed_curve_aliases(conn)
    seed_properties(conn)
