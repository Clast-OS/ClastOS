from dataclasses import dataclass
from typing import Any, Optional


@dataclass
class CurveMatch:
    curve_id: str
    curve_name: str
    curve_name_original: Optional[str]
    unit: str
    point_count: int
    dataset_id: str
    pwls_property_id: Optional[str]
    pwls_property_name: Optional[str]
    quantity_type: Optional[str]
    resolved_via: str


@dataclass
class FilterMeta:
    filter_id: str
    logic: str
    inverted: bool
    column: Optional[str]
    active: bool
    static_pass: Optional[bool]
    column_index: Optional[int] = None


QueryResult = tuple[str, list[Any], list[FilterMeta]]
