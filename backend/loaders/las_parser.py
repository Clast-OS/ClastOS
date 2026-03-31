"""LAS parser — thin orchestrator that delegates to specialized modules."""
from typing import Dict, Any, List
from dataclasses import dataclass, field

from loaders.las_section_parser import (
    split_sections, parse_version_section, parse_well_section,
    parse_curve_section, parse_ascii_section,
)
from loaders.las_data_processor import process_curve_data, get_alias_map


@dataclass
class ParseResult:
    las_version: str = "2.0"
    well_metadata: Dict[str, Any] = field(default_factory=dict)
    curves: List[Dict[str, Any]] = field(default_factory=list)
    null_summary: Dict[str, Any] = field(default_factory=lambda: {
        "declared_null": None, "declared_null_count": 0,
        "common_null_suspects": [], "out_of_range_count": 0,
        "flat_line_intervals": [], "depth_gaps": [],
    })
    warnings: List[str] = field(default_factory=list)
    errors: List[str] = field(default_factory=list)


class LASParser:
    def __init__(self, target_unit_system: str = 'm'):
        self.target_unit_system = target_unit_system

    def parse(self, content: str) -> ParseResult:
        result = ParseResult()
        try:
            sections = split_sections(content)
            v_section = sections.get('VERSION', sections.get('V', ''))
            result.las_version, wrap = parse_version_section(v_section)
            w_section = sections.get('WELL', sections.get('W', ''))
            result.well_metadata = parse_well_section(w_section)
            result.null_summary['declared_null'] = result.well_metadata.get('NULL')
            c_section = sections.get('CURVE', sections.get('C', ''))
            curve_definitions = parse_curve_section(c_section, get_alias_map())
            a_section = sections.get('ASCII', sections.get('A', ''))
            if not a_section:
                result.errors.append("Missing ~A (ASCII) section.")
                return result
            data_rows = parse_ascii_section(a_section, wrap, len(curve_definitions))
            if not data_rows:
                result.errors.append("No data found in ~A section.")
                return result
            process_curve_data(result, curve_definitions, data_rows, self.target_unit_system)
        except Exception as e:
            result.errors.append(f"Fatal parser error: {str(e)}")
        return result
