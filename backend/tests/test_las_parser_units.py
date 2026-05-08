"""Tests for LAS unit conversion and mnemonic aliasing."""
import pytest
from loaders.las_parser import LASParser

pytestmark = pytest.mark.usefixtures("las_parser_db")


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
    parser = LASParser()
    result = parser.parse(las_content)
    assert result.curves[1]['mnemonic_original'] == "GAMMA"
    assert result.curves[1]['mnemonic_standard'] == "GR"
    assert result.curves[1]['pwls_property_id'] == "123"
