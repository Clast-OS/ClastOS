from __future__ import annotations

from .models import NodeInput
from .record import UserNodeRecord
from .workflow_payloads import (
    curve_payload,
    dataframe_payload,
    dataset_payload,
    project_payload,
    well_payload,
)
from .workflow_scope_rows import mark_used, matching_rows, scoped_rows

_MISSING = object()


def bind_inputs(conn, node: UserNodeRecord, scope: dict | None) -> dict:
    rows = scoped_rows(scope)
    used: set[str] = set()
    values: dict[str, object] = {}
    for item in node.inputs:
        value = _bind_item(conn, item, rows, used)
        if value is _MISSING and item.required:
            raise ValueError(f"Required user-node input `{item.id}` could not be bound.")
        if value is not _MISSING:
            values[item.id.strip()] = value
    return values


def _bind_item(conn, item: NodeInput, rows: list[dict], used: set[str]):
    if item.type == "Project":
        return project_payload(conn)
    if item.type == "Curve":
        return _curve_value(conn, item, rows, used)
    if item.type == "DataFrame":
        return _dataframe_value(conn, item, rows, used)
    matches = matching_rows(conn, item, rows, used)
    if not matches:
        return _MISSING
    if item.type == "Well":
        return _single_or_many([well_payload(row) for row in matches], item.multiple)
    if item.type == "Dataset":
        return _single_or_many([dataset_payload(row) for row in matches], item.multiple)
    return _MISSING


def _curve_value(conn, item: NodeInput, rows: list[dict], used: set[str]):
    matches = matching_rows(conn, item, rows, used)
    if not matches:
        return _MISSING
    selected = matches if item.multiple else matches[:1]
    mark_used(selected, used)
    payloads = [curve_payload(conn, row) for row in selected]
    return payloads if item.multiple else payloads[0]


def _dataframe_value(conn, item: NodeInput, rows: list[dict], used: set[str]):
    matches = matching_rows(conn, item, rows, used)
    if not matches:
        return _MISSING
    selected = matches
    mark_used(selected, used)
    return dataframe_payload(conn, selected)


def _single_or_many(values: list[dict], multiple: bool):
    unique = _unique(values)
    return unique if multiple else unique[0]


def _unique(values: list[dict]) -> list[dict]:
    seen: set[tuple] = set()
    result = []
    for item in values:
        key = tuple(sorted(item.items()))
        if key not in seen:
            seen.add(key)
            result.append(item)
    return result
