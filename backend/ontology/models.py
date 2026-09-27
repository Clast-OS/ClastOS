"""Ontology object shapes. JSON-safe TypedDicts, no logic."""
from __future__ import annotations

from typing import Any, TypedDict


class OntologyObject(TypedDict, total=False):
    object_type: str
    object_id: str
    label: str
    well_id: str
    dataset_id: str
    measurement: str
    family: str
    interfaces: list[str]
    properties: dict[str, Any]


class OntologyLink(TypedDict):
    link_type: str
    from_type: str
    from_id: str
    to_type: str
    to_id: str
