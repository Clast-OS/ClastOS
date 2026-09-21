"""DLIS parser tests over synthetic dliswriter fixtures (built at test time)."""
import numpy as np
import pytest

dliswriter = pytest.importorskip("dliswriter")

from loaders.dlis_parser import parse_dlis_file
from tests.dlis_fixture_files import (
    write_dlis,
    write_two_frame_dlis,
    write_two_logical_file_dlis,
)


def test_parse_frame_channels_values_and_units(tmp_path):
    path = write_dlis(tmp_path / "test.dlis")
    result = parse_dlis_file(str(path))
    assert result["file_type"] == "dlis"
    assert result["well_metadata"]["WELL"] == "TEST-WELL"
    assert result["selected_frame"] == "TEST-FRAME"
    by_name = {curve["mnemonic_original"]: curve for curve in result["curves"]}
    assert set(by_name) == {"DEPT", "GR"}
    assert by_name["GR"]["unit_original"] == "gAPI"
    assert by_name["DEPT"]["data"]["values"] == pytest.approx(
        np.arange(100.0, 105.0, 0.5).tolist()
    )
    assert result["primary_depths"] == pytest.approx(np.arange(100.0, 105.0, 0.5).tolist())
    assert result["errors"] == []
    assert result["skipped_channels"] == []


def test_preview_truncates_transport_but_reports_full_stats(tmp_path):
    depths = np.arange(100.0, 100.0 + 600 * 0.1, 0.1)
    path = write_dlis(tmp_path / "big.dlis", depths=depths)
    result = parse_dlis_file(str(path), preview_only=True)
    by_name = {curve["mnemonic_original"]: curve for curve in result["curves"]}
    assert len(by_name["GR"]["data"]["values"]) == 500
    assert len(result["primary_depths"]) == 500
    assert by_name["GR"]["data"]["max"] == pytest.approx(90.0)


def test_full_parse_returns_arrays_and_flags(tmp_path):
    path = write_dlis(tmp_path / "full.dlis")
    result = parse_dlis_file(str(path), preview_only=False)
    by_name = {curve["mnemonic_original"]: curve for curve in result["curves"]}
    assert isinstance(by_name["GR"]["data"]["values"], np.ndarray)
    assert set(np.unique(by_name["GR"]["data"]["quality_flags"])) == {0}
    assert isinstance(result["primary_depths"], np.ndarray)


def test_logical_file_selection_and_listing(tmp_path):
    path = write_two_logical_file_dlis(tmp_path / "two.dlis")
    first = parse_dlis_file(str(path), logical_file_index=0)
    second = parse_dlis_file(str(path), logical_file_index=1)
    assert [item["id"] for item in first["logical_files"]] == ["FILE-0", "FILE-1"]
    assert first["well_metadata"]["WELL"] == "WELL-A"
    assert second["well_metadata"]["WELL"] == "WELL-B"
    assert second["selected_logical_file"] == 1
    assert second["selected_frame"] == "FRAME-1"


def test_logical_file_index_out_of_range(tmp_path):
    path = write_dlis(tmp_path / "one.dlis")
    with pytest.raises(RuntimeError, match="out of range"):
        parse_dlis_file(str(path), logical_file_index=3)


def test_frame_selection_and_unknown_frame(tmp_path):
    path = write_two_frame_dlis(tmp_path / "frames.dlis")
    result = parse_dlis_file(str(path), frame_name="FRAME-B")
    assert result["selected_frame"] == "FRAME-B"
    assert {curve["mnemonic_original"] for curve in result["curves"]} == {"DEPT2", "DT"}
    with pytest.raises(RuntimeError, match="FRAME-Z.*FRAME-A.*FRAME-B"):
        parse_dlis_file(str(path), frame_name="FRAME-Z")


def test_frame_without_depth_index_is_rejected(tmp_path):
    path = write_dlis(tmp_path / "noindex.dlis", with_index=False)
    with pytest.raises(RuntimeError, match="no depth index"):
        parse_dlis_file(str(path))


def test_missing_file():
    with pytest.raises(FileNotFoundError):
        parse_dlis_file("/nonexistent/path/run.dlis")


def test_garbage_bytes_are_rejected_plainly(tmp_path):
    bad = tmp_path / "bad.dlis"
    bad.write_bytes(b"this is not a DLIS file at all" * 10)
    with pytest.raises(RuntimeError, match="Could not read DLIS file"):
        parse_dlis_file(str(bad))
