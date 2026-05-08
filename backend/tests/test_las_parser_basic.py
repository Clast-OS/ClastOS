"""LAS parser tests: basic parsing and version detection."""
import pytest
from loaders.las_parser import LASParser

pytestmark = pytest.mark.usefixtures("las_parser_db")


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
    assert result.curves[0]['mnemonic_standard'] == "DEPT"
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
