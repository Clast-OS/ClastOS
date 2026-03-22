from __future__ import annotations

from typing import Optional
from uuid import UUID

import numpy as np


def is_uuid(value: str) -> bool:
    try:
        UUID(value)
        return True
    except (TypeError, ValueError):
        return False


def range_values(values: list[float]) -> dict[str, float | None]:
    if not values:
        return {"min": None, "max": None}
    return {"min": float(min(values)), "max": float(max(values))}


def parse_depths(depths: Optional[list[str]]) -> dict[str, set[float]]:
    result: dict[str, set[float]] = {}
    if not depths:
        return result
    for item in depths:
        parts = item.split("|")
        if len(parts) == 2:
            result.setdefault(parts[0], set()).add(round(float(parts[1]), 4))
    return result


def selected_mask(values: np.ndarray, targets: set[float]) -> np.ndarray:
    return np.array([round(float(value), 4) in targets for value in values])


def is_porosity(quantity_type: Optional[str]) -> bool:
    return bool(quantity_type and "porosity" in quantity_type)


def is_resistivity(quantity_type: Optional[str]) -> bool:
    return bool(quantity_type and "resistivity" in quantity_type)
