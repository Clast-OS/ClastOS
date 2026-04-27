from __future__ import annotations

from typing import Any

from .record import UserNodeRecord

KEYS = {
    "Curve": "curves",
    "DataFrame": "dataframes",
    "Dataset": "datasets",
    "Table": "tables",
    "Summary": "summary",
}


def validate_outputs(node: UserNodeRecord, outputs: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    for item in node.outputs:
        key = KEYS.get(item.type)
        if key is None:
            continue
        if key not in outputs:
            errors.append(f"Missing `{key}` for output `{item.id}`.")
        elif item.type == "Summary" and not isinstance(outputs[key], dict):
            errors.append("`summary` must be an object.")
        elif item.type != "Summary" and not isinstance(outputs[key], list):
            errors.append(f"`{key}` must be a list.")
    if "curves" in outputs:
        _validate_curves(outputs["curves"], errors)
    return errors


def _validate_curves(value: Any, errors: list[str]) -> None:
    if not isinstance(value, list):
        return
    for idx, curve in enumerate(value):
        if not isinstance(curve, dict):
            errors.append(f"`curves[{idx}]` must be an object.")
            continue
        for key in ("name", "values", "unit"):
            if key not in curve:
                errors.append(f"`curves[{idx}]` missing `{key}`.")
        if "values" in curve and not isinstance(curve["values"], list):
            errors.append(f"`curves[{idx}].values` must be a list.")
