"""DLIS parser tests over synthetic dliswriter fixtures (built at test time)."""
import json

import numpy as np
import pytest

dliswriter = pytest.importorskip("dliswriter")

from loaders.dlis_parser import iter_dlis_frames, parse_dlis_file
from tests.dlis_fixture_files import (
    write_dlis,
    write_indexless_frame_dlis,
    write_two_frame_dlis,
    write_two_logical_file_dlis,
    write_waveform_dlis,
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


def test_iter_frames_yields_every_frame(tmp_path):
    path = write_two_frame_dlis(tmp_path / "frames.dlis")
    frames = list(iter_dlis_frames(str(path)))
    assert [item["frame"] for item in frames] == ["FRAME-A", "FRAME-B"]
    assert all("result" in item for item in frames)
    assert frames[1]["result"]["selected_frame"] == "FRAME-B"


def test_iter_frames_reports_unloadable_frame_instead_of_raising(tmp_path):
    path = write_indexless_frame_dlis(tmp_path / "mixed.dlis")
    frames = list(iter_dlis_frames(str(path)))
    assert [item["frame"] for item in frames] == ["FRAME-A", "FRAME-B"]
    assert "result" in frames[0]
    assert "error" in frames[1]
    assert "no depth index" in frames[1]["error"]


def test_waveform_channels_are_extracted_for_commit(tmp_path):
    path = write_waveform_dlis(tmp_path / "wave.dlis")
    result = parse_dlis_file(str(path))
    assert [wf["mnemonic_original"] for wf in result["waveforms"]] == [
        "WFA3_MONO", "FARR"
    ]
    assert result["skipped_channels"] == []
    wave, farr = result["waveforms"]
    assert wave["dtype"] == "int16"
    assert wave["shape"] == [8, 32]
    assert wave["dimension"] == [32]
    assert wave["unit_original"] == ""
    assert wave["values"].dtype == np.int16
    # The frame's depths descend, so the depth sort must reorder the traces:
    # the shallowest level carries the last source row.
    expected = np.arange(7 * 32, 8 * 32, dtype=np.int16) - 1000
    assert (wave["values"][0] == expected).all()
    assert farr["dtype"] == "float64"
    assert farr["shape"] == [8, 4]


def test_waveform_info_drops_dlis_singleton_axes():
    """SonicScanner waveforms arrive as [levels, 1, 13, 512]; store [levels, 13, 512]."""
    from types import SimpleNamespace

    from loaders.dlis_parser import _waveform_info

    channel = SimpleNamespace(
        name="WFA3_MONO", units="", long_name="monopole", dimension=[1, 3, 4]
    )
    raw = np.arange(2 * 1 * 3 * 4, dtype=np.int16).reshape(2, 1, 3, 4)
    info = _waveform_info(channel, raw, preview_only=False)
    assert info["shape"] == [2, 3, 4]
    assert info["dimension"] == [1, 3, 4]
    assert info["n_levels"] == 2
    assert info["values"].shape == (2, 3, 4)
    # Constant channels and non-numeric arrays are not waveforms.
    assert _waveform_info(channel, np.zeros((), dtype=np.int16), preview_only=False) is None
    assert _waveform_info(channel, None, preview_only=False) is None


def test_preview_carries_waveform_geometry_only(tmp_path):
    path = write_waveform_dlis(tmp_path / "wave.dlis")
    result = parse_dlis_file(str(path), preview_only=True)
    assert [wf["mnemonic_original"] for wf in result["waveforms"]] == [
        "WFA3_MONO", "FARR"
    ]
    for waveform in result["waveforms"]:
        assert "values" not in waveform
        assert waveform["n_levels"] == 8
    assert result["waveforms"][0]["shape"] == [8, 32]
    # The analyze payload crosses HTTP as JSON: no ndarray may hide anywhere.
    json.dumps(result)


def test_iter_frames_named_frame_narrows_the_walk(tmp_path):
    path = write_two_logical_file_dlis(tmp_path / "two.dlis")
    frames = list(iter_dlis_frames(str(path), frame_name="FRAME-1"))
    assert [item["frame"] for item in frames] == ["FRAME-1"]
    assert frames[0]["result"]["well_metadata"]["WELL"] == "WELL-B"


def test_missing_file():
    with pytest.raises(FileNotFoundError):
        parse_dlis_file("/nonexistent/path/run.dlis")


def test_garbage_bytes_are_rejected_plainly(tmp_path):
    bad = tmp_path / "bad.dlis"
    bad.write_bytes(b"this is not a DLIS file at all" * 10)
    with pytest.raises(RuntimeError, match="Could not read DLIS file"):
        parse_dlis_file(str(bad))
