from typing import Any

from .curves import get_curve_tools
from .inventory import get_inventory_tools
from .petrophysics import get_petrophysics_tools
from .project import get_project_tools


def get_tools() -> list[Any]:
    return [*get_project_tools(), *get_inventory_tools(), *get_curve_tools(), *get_petrophysics_tools()]
