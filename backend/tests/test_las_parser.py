import pytest
import os
from loaders.las_parser import LASParser, ParseResult
from database.connection import get_db
from database.schema import init_schema

@pytest.fixture(autouse=True)
def setup_db():
    get_db.initialize(':memory:')
    conn = get_db.get_connection()
    init_schema(conn)
    
    # Seed for tests (only things not already in schema.py)
    conn.execute("INSERT INTO users (user_id, username, machine_name, role) VALUES ('u1', 'test', 'mach', 'admin')")
    
    # Aliases are not seeded in schema.py, so we add them
    conn.execute("""
        INSERT INTO aliases (alias_id, original_name, standard_mnemonic, pwls_property_id, pwls_tool_class, confidence, source) 
        VALUES ('a1', 'GAMMA', 'GR', '123', 'nuclear', 'high', 'pwls')
    """)
    
    # GR range and -999.25 are already seeded by init_schema()
    
    yield
    get_db.close()

def test_parse_minimal_las():
    las_content = """~Version
VERS. 1.2 : LAS VERSION
WRAP. NO : NO WRAP
~Well
STRT.M 100.0 : 
STOP.M 101.0 : 
STEP.M 0.5 : 
NULL. -9999.25 :
WELL. TEST WELL :
~Curve
DEPT.M : DEPTH
GR.GAPI : GAMMA RAY
~A
100.0 10.0
100.5 15.0
101.0 20.0
"""
    parser = LASParser(target_unit_system='m')
    result = parser.parse(las_content)
    
    assert result.las_version == "1.2"
    assert result.well_metadata['WELL'] == "TEST WELL"
    assert len(result.curves) == 2
    assert result.curves[0]['mnemonic_standard'] == "DEPT" # Fallback if not aliased
    assert result.curves[1]['mnemonic_standard'] == "GR"
    assert result.curves[0]['data']['depth'] == [100.0, 100.5, 101.0]
    assert result.curves[1]['data']['values'] == [10.0, 15.0, 20.0]

def test_parse_las_20():
    las_content = """~V
VERS. 2.0 :
WRAP. NO :
~W
WELL. WELL 20 :
~C
DEPT.M :
GR.GAPI :
~P
TEMP.C 25.0 : TEMPERATURE
~A
100.0 50.0
"""
    parser = LASParser()
    result = parser.parse(las_content)
    assert result.las_version == "2.0"
    assert result.well_metadata['WELL'] == "WELL 20"

def test_parse_null_values():
    las_content = """~V
VERS. 1.2 :
~W
NULL. -9999.25 :
~C
DEPT.M :
GR.GAPI :
~A
100.0 -9999.25
100.5 15.0
101.0 -999.25
"""
    parser = LASParser()
    result = parser.parse(las_content)
    
    gr_data = result.curves[1]['data']
    # -9999.25 is declared null -> flag 3
    assert gr_data['values'][0] is None
    assert gr_data['quality_flags'][0] == 3
    
    # 15.0 is valid -> flag 0
    assert gr_data['values'][1] == 15.0
    assert gr_data['quality_flags'][1] == 0

    # -999.25 is common null (registry) but not declared -> flag 1 (suspect)
    assert gr_data['values'][2] is None
    assert gr_data['quality_flags'][2] == 1

def test_parse_unit_conversion_ft_to_m():
    las_content = """~W
STRT.FT 100.0 :
STOP.FT 110.0 :
~C
DEPT.FT :
GR.GAPI :
~A
100.0 50.0
"""
    # Project is in METERS
    parser = LASParser(target_unit_system='m')
    result = parser.parse(las_content)
    
    depths = result.curves[0]['data']['depth']
    assert depths[0] == pytest.approx(100.0 * 0.3048)

def test_parse_unit_conversion_m_to_ft():
    las_content = """~W
STRT.M 10.0 :
~C
DEPT.M :
GR.GAPI :
~A
10.0 50.0
"""
    # Project is in FEET
    parser = LASParser(target_unit_system='ft')
    result = parser.parse(las_content)
    
    depths = result.curves[0]['data']['depth']
    assert depths[0] == pytest.approx(10.0 * 3.28084)

def test_parse_non_standard_mnemonic():
    las_content = """~C
DEPT.M : 
GAMMA.GAPI :
~A
100.0 45.0
"""
    # GAMMA should map to GR via setup_db alias 'GAMMA' -> 'GR'
    parser = LASParser()
    result = parser.parse(las_content)
    
    assert result.curves[1]['mnemonic_original'] == "GAMMA"
    assert result.curves[1]['mnemonic_standard'] == "GR"
    assert result.curves[1]['pwls_property_id'] == "123"

def test_parse_out_of_range():
    las_content = """~C
DEPT.M :
GR.GAPI :
~A
100.0 600.0
"""
    # GR range is 0-500. 600 is out of range.
    parser = LASParser()
    result = parser.parse(las_content)
    
    assert result.curves[1]['data']['quality_flags'][0] == 1
    assert result.null_summary['out_of_range_count'] == 1

def test_parse_flat_line():
    # 15 identical values for GR
    data = "\n".join([f"{100.0 + i*0.5} 50.0" for i in range(15)])
    las_content = f"""~C
DEPT.M :
GR.GAPI :
~A
{data}
"""
    parser = LASParser()
    result = parser.parse(las_content)
    
    flags = result.curves[1]['data']['quality_flags']
    # After 10 consecutive, they get flagged. 
    # Our impl flags the ones *in* the sequence once detected or at the end.
    # We expect some 1s.
    assert 1 in flags
    assert len(result.null_summary['flat_line_intervals']) > 0

def test_parse_missing_well_section():
    las_content = """~Version
VERS. 2.0 :
~Curve
DEPT.M :
~A
100.0
"""
    parser = LASParser()
    result = parser.parse(las_content)
    # Shouldn't crash and returns empty metadata
    assert result.well_metadata == {}

def test_parse_wrap_yes():
    # WRAP YES: DEPT and GR on different lines
    las_content = """~V
VERS. 2.0 :
WRAP. YES :
~C
DEPT.M :
GR.GAPI :
~A
100.0
50.0
100.5
60.0
"""
    parser = LASParser()
    result = parser.parse(las_content)
    
    assert len(result.curves[0]['data']['depth_original']) == 2
    assert result.curves[0]['data']['depth_original'] == [100.0, 100.5]
    assert result.curves[1]['data']['values_original'] == [50.0, 60.0]
