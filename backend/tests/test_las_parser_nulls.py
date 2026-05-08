"""Tests for LAS null value handling: declared nulls, common nulls, out-of-range, flat lines."""
import pytest
from loaders.las_parser import LASParser

pytestmark = pytest.mark.usefixtures("las_parser_db")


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
    assert gr_data['values'][0] is None
    assert gr_data['quality_flags'][0] == 3
    assert gr_data['values'][1] == 15.0
    assert gr_data['quality_flags'][1] == 0
    assert gr_data['values'][2] is None
    assert gr_data['quality_flags'][2] == 1


def test_parse_out_of_range():
    las_content = """~C
DEPT.M :
GR.GAPI :
~A
100.0 600.0
"""
    parser = LASParser()
    result = parser.parse(las_content)
    assert result.curves[1]['data']['quality_flags'][0] == 1
    assert result.null_summary['out_of_range_count'] == 1


def test_parse_flat_line():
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
    assert 1 in flags
    assert len(result.null_summary['flat_line_intervals']) > 0
