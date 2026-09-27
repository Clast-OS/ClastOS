"""Ontology public facade. Other subsystems import from here."""
from .registry import INTERFACES, LINK_TYPES, OBJECT_TYPES, list_object_types
from .service import describe, get_object, list_links, resolve_project_id, search_objects

__all__ = [
    "OBJECT_TYPES",
    "LINK_TYPES",
    "INTERFACES",
    "describe",
    "get_object",
    "list_links",
    "list_object_types",
    "resolve_project_id",
    "search_objects",
]
