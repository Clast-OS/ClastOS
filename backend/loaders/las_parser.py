import re
import os
from typing import Dict, Any, List, Optional
from dataclasses import dataclass, field
from database.connection import get_db

@dataclass
class ParseResult:
    las_version: str = "2.0"
    well_metadata: Dict[str, Any] = field(default_factory=dict)
    curves: List[Dict[str, Any]] = field(default_factory=list)
    null_summary: Dict[str, Any] = field(default_factory=lambda: {
        "declared_null": None,
        "declared_null_count": 0,
        "common_null_suspects": [],
        "out_of_range_count": 0,
        "flat_line_intervals": [],
        "depth_gaps": []
    })
    warnings: List[str] = field(default_factory=list)
    errors: List[str] = field(default_factory=list)

class LASParser:
    def __init__(self, target_unit_system: str = 'm'):
        self.target_unit_system = target_unit_system
        self.conversion_factor_ft_to_m = 0.3048
        self.conversion_factor_m_to_ft = 3.28084
        
    def parse(self, content: str) -> ParseResult:
        result = ParseResult()
        try:
            sections = self._split_sections(content)
            
            # 1. Parse Version Section
            v_section = sections.get('VERSION', sections.get('V', ''))
            result.las_version, wrap = self._parse_version_section(v_section)
            
            # 2. Parse Well Section
            w_section = sections.get('WELL', sections.get('W', ''))
            result.well_metadata = self._parse_well_section(w_section)
            declared_null = result.well_metadata.get('NULL')
            result.null_summary['declared_null'] = declared_null
            
            # 3. Parse Curve Section
            c_section = sections.get('CURVE', sections.get('C', ''))
            curve_definitions = self._parse_curve_section(c_section)
            
            # 4. Parse ASCII Data
            # ~A or ~ASCII
            a_section = sections.get('ASCII', sections.get('A', ''))
            if not a_section:
                result.errors.append("Missing ~A (ASCII) section.")
                return result
                
            data_rows = self._parse_ascii_section(a_section, wrap, len(curve_definitions))
            if not data_rows:
                result.errors.append("No data found in ~A section.")
                return result

            # 5. Process Curves (Unit Conversion & Null Resolution)
            self._process_data(result, curve_definitions, data_rows)
            
        except Exception as e:
            result.errors.append(f"Fatal parser error: {str(e)}")
            
        return result

    def _split_sections(self, content: str) -> Dict[str, str]:
        sections = {}
        current_section = None
        current_content = []
        
        for line in content.splitlines():
            line = line.strip()
            if not line or line.startswith('#'):
                continue
                
            if line.startswith('~'):
                if current_section:
                    sections[current_section] = "\n".join(current_content)
                
                # Extract section name - be more permissive
                match = re.match(r'~(\w)', line) # Match at least one char
                if match:
                    # Map common section names
                    raw_name = line[1:].split()[0].upper()
                    if raw_name.startswith('V'): current_section = 'VERSION'
                    elif raw_name.startswith('W'): current_section = 'WELL'
                    elif raw_name.startswith('C'): current_section = 'CURVE'
                    elif raw_name.startswith('P'): current_section = 'PARAMETER'
                    elif raw_name.startswith('O'): current_section = 'OTHER'
                    elif raw_name.startswith('A'): current_section = 'ASCII'
                    else: current_section = raw_name
                    
                    current_content = []
            elif current_section:
                current_content.append(line)
                
        if current_section:
            sections[current_section] = "\n".join(current_content)
            
        return sections

    def _parse_version_section(self, section: str) -> (str, bool):
        version = "2.0"
        wrap = False
        for line in section.splitlines():
            item = self._parse_header_line(line)
            if item:
                mnem, unit, val, desc = item
                if mnem == 'VERS': version = val
                if mnem == 'WRAP': wrap = 'YES' in val.upper()
        return version, wrap

    def _parse_well_section(self, section: str) -> Dict[str, Any]:
        metadata = {}
        for line in section.splitlines():
            item = self._parse_header_line(line)
            if item:
                mnem, unit, val, desc = item
                if mnem in ['STRT', 'STOP', 'STEP', 'NULL']:
                    try:
                        metadata[mnem] = float(val)
                    except ValueError:
                        metadata[mnem] = val
                else:
                    metadata[mnem] = val
                
                if unit:
                    metadata[f"{mnem}_UNIT"] = unit
                    
        return metadata

    def _parse_curve_section(self, section: str) -> List[Dict[str, Any]]:
        curves = []
        alias_map = self._get_alias_map()
        
        for line in section.splitlines():
            item = self._parse_header_line(line)
            if item:
                mnem_orig, unit, api, desc = item
                standard = alias_map.get(mnem_orig, {"mnemonic": mnem_orig, "id": None, "class": None})
                
                curves.append({
                    "mnemonic_original": mnem_orig,
                    "mnemonic_standard": standard["mnemonic"],
                    "pwls_property_id": standard["id"],
                    "pwls_tool_class": standard["class"],
                    "unit_original": unit,
                    "description": desc
                })
        return curves

    def _parse_header_line(self, line: str) -> Optional[tuple]:
        if not line or line.startswith('#') or line.startswith('~'):
            return None
            
        try:
            if ':' not in line: return None
            head_part, desc = line.split(':', 1)
            desc = desc.strip()
            
            if '.' not in head_part: return None
            dot_idx = head_part.find('.')
            mnem = head_part[:dot_idx].strip().upper()
            
            rest = head_part[dot_idx+1:]
            
            if rest and rest[0].isspace():
                unit = ""
                val = rest.strip()
            else:
                parts = rest.split(None, 1)
                if len(parts) == 2:
                    unit = parts[0].strip()
                    val = parts[1].strip()
                elif len(parts) == 1:
                    # check if numeric
                    if re.match(r'^-?[\d\.]+$', parts[0]):
                        unit = ""
                        val = parts[0].strip()
                    else:
                        unit = parts[0].strip()
                        val = ""
                else:
                    unit = ""
                    val = ""
                
            return (mnem, unit, val, desc)
        except Exception:
            return None

    def _parse_ascii_section(self, section: str, wrap: bool, expected_cols: int) -> List[List[float]]:
        rows = []
        all_values = []
        for line in section.splitlines():
            if not line or line.strip().startswith('#'): continue
            parts = line.split()
            for p in parts:
                try:
                    all_values.append(float(p))
                except ValueError:
                    all_values.append(float('nan'))

        for i in range(0, len(all_values), expected_cols):
            row = all_values[i:i+expected_cols]
            if len(row) == expected_cols:
                rows.append(list(row))
        return rows

    def _process_data(self, result: ParseResult, curves: List[Dict[str, Any]], rows: List[List[float]]):
        if not rows: return
        
        declared_null = result.well_metadata.get('NULL')
        depth_unit = result.well_metadata.get('STRT_UNIT', 'M').upper()
        
        common_nulls = self._get_common_nulls()
        ranges = self._get_curve_ranges()

        cols = list(zip(*rows))
        
        for idx, curve_def in enumerate(curves):
            raw_values = list(cols[idx])
            is_depth = (idx == 0)
            unit_orig = curve_def['unit_original'] if not is_depth else depth_unit
            
            factor = 1.0
            if unit_orig in ['F', 'FT', 'FEET'] and self.target_unit_system == 'm':
                factor = self.conversion_factor_ft_to_m
            elif unit_orig in ['M', 'METERS'] and self.target_unit_system == 'ft':
                factor = self.conversion_factor_m_to_ft

            converted_data = [] 
            original_data = []  
            quality_flags = []
            
            curve_type = curve_def['mnemonic_standard']
            range_cfg = ranges.get(curve_type, {"min": -float('inf'), "max": float('inf')})

            flat_count = 0
            last_val = None

            for v in raw_values:
                original_data.append(v)
                
                is_decl_null = (declared_null is not None and abs(v - declared_null) < 1e-6)
                if is_decl_null:
                    converted_data.append(None)
                    quality_flags.append(3)
                    flat_count = 0
                    continue
                
                is_common_null = False
                for cn in common_nulls:
                    if abs(v - cn) < 1e-6:
                        is_common_null = True
                        break
                
                if is_common_null:
                    converted_data.append(None)
                    quality_flags.append(1)
                    flat_count = 0
                    continue

                conv_v = v * factor
                converted_data.append(conv_v)
                flag = 0
                
                if conv_v < range_cfg['min'] or conv_v > range_cfg['max']:
                    flag = 1
                    result.null_summary['out_of_range_count'] += 1

                if last_val is not None and abs(v - last_val) < 1e-7:
                    flat_count += 1
                else:
                    if flat_count >= 10:
                        for i in range(len(quality_flags) - flat_count, len(quality_flags)):
                             quality_flags[i] = 1
                        result.null_summary['flat_line_intervals'].append({
                            "mnemonic": curve_def['mnemonic_original'],
                            "start_idx": len(quality_flags) - flat_count
                        })
                    flat_count = 1
                
                last_val = v
                quality_flags.append(flag)

            if flat_count >= 10:
                for i in range(len(quality_flags) - flat_count, len(quality_flags)):
                    quality_flags[i] = 1
                result.null_summary['flat_line_intervals'].append({"mnemonic": curve_def['mnemonic_original'], "start_idx": len(quality_flags) - flat_count})

            if is_depth:
                self._detect_gaps(result, [d for d in converted_data if d is not None])

            curve_def['data'] = {
                "depth": converted_data if is_depth else [],
                "depth_original": original_data if is_depth else [],
                "values": converted_data if not is_depth else [],
                "values_original": original_data if not is_depth else [],
                "quality_flags": quality_flags
            }
            result.curves.append(curve_def)

    def _detect_gaps(self, result: ParseResult, depths: List[float]):
        if len(depths) < 2: return
        step = result.well_metadata.get('STEP')
        if not step or step == 0:
            step = abs(depths[1] - depths[0])
            
        for i in range(1, len(depths)):
            diff = abs(depths[i] - depths[i-1])
            if diff > abs(step) * 2.5:
                result.null_summary['depth_gaps'].append({"from": depths[i-1], "to": depths[i], "gap": diff})

    def _get_alias_map(self) -> Dict[str, Dict[str, Any]]:
        try:
            conn = get_db.get_connection()
            rows = conn.execute("SELECT original_name, standard_mnemonic, pwls_property_id, pwls_tool_class FROM aliases").fetchall()
            return {r[0].upper(): {"mnemonic": r[1], "id": r[2], "class": r[3]} for r in rows}
        except Exception:
            return {"GAMMA": {"mnemonic": "GR", "id": "123", "class": "nuclear"}, "DEPT": {"mnemonic": "DEPTH", "id": None, "class": None}}

    def _get_common_nulls(self) -> List[float]:
        try:
            conn = get_db.get_connection()
            rows = conn.execute("SELECT value FROM null_value_registry").fetchall()
            return [r[0] for r in rows]
        except Exception:
            return [-999.25, -999.0, 1e30, -1e30]

    def _get_curve_ranges(self) -> Dict[str, Dict[str, float]]:
        try:
            conn = get_db.get_connection()
            rows = conn.execute("SELECT curve_type, min_physical, max_physical FROM curve_type_ranges").fetchall()
            return {r[0]: {"min": r[1], "max": r[2]} for r in rows}
        except Exception:
            return {"GR": {"min": 0, "max": 500}}
