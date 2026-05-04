from __future__ import annotations

from typing import Any

DEFAULT_REQUIREMENT = {"axis": "measurement", "value": "gamma_ray"}


def vshale_scope_rows(scope: dict[str, Any], config: dict[str, Any]) -> list[dict[str, Any]]:
    resolved = scope.get("resolved") or []
    if not resolved:
        return [scope]
    requirement = _input_requirement(config)
    matches = [row for row in resolved if _matches(row, requirement)]
    if not matches:
        value = requirement.get("value") or "gamma_ray"
        raise ValueError(f"Vshale scope does not contain a matching `{value}` curve.")
    return matches


def _input_requirement(config: dict[str, Any]) -> dict[str, Any]:
    item = config.get("input_requirement") or config.get("inputRequirement")
    return item if isinstance(item, dict) and item.get("value") else DEFAULT_REQUIREMENT


def _matches(row: dict[str, Any], requirement: dict[str, Any]) -> bool:
    axis = str(requirement.get("axis") or "measurement").lower()
    value = str(requirement.get("value") or "").lower()
    if not value:
        return True
    if _row_requirement_matches(row, axis, value):
        return True
    if axis == "mnemonic":
        return str(row.get("curve_name") or "").lower() == value
    return str(row.get("measurement") or row.get("quantity_type") or "").lower() == value


def _row_requirement_matches(row: dict[str, Any], axis: str, value: str) -> bool:
    item = row.get("requirement")
    if not isinstance(item, dict):
        return False
    return (
        str(item.get("axis") or "").lower() == axis
        and str(item.get("value") or "").lower() == value
    )
