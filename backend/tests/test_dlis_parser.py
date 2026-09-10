from loaders.dlis_parser import DLISParser


def test_parse_minimal_dlis_header():
    result = DLISParser().parse(b"\x20\x00\x00\x10payload")
    assert result.file_type == "dlis"
    assert result.storage_unit_label == 8192
    assert result.logical_record_segment_length == 16
    assert result.errors == []


def test_parse_short_dlis_header():
    result = DLISParser().parse(b"\x20\x00")
    assert result.storage_unit_label is None
    assert result.errors == ["DLIS header requires at least 4 bytes."]
