"""LAS parser tests: edge cases, missing sections, wrap handling."""
import pytest
from loaders.las_parser import LASParser

pytestmark = pytest.mark.usefixtures("las_parser_db")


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
    assert result.well_metadata == {}


def test_parse_wrap_yes():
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
