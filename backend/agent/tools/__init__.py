from typing import Any

from .petrophysics import get_petrophysics_tools


def get_tools() -> list[Any]:
    return [*get_petrophysics_tools()]
