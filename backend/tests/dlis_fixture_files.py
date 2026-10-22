"""Synthetic DLIS fixtures built at test time with dliswriter.

Nothing here is committed: every fixture is generated into tmp paths during
the test run. Requires the `dliswriter` package from requirements.txt.
"""
from __future__ import annotations

import numpy as np

dliswriter = __import__("dliswriter")
DLISFile = dliswriter.DLISFile


def write_dlis(
    path,
    *,
    well: str = "TEST-WELL",
    company: str = "ClastOS",
    depths: np.ndarray | None = None,
    gr_start: float = 10.0,
    gr_stop: float = 90.0,
    frame: str = "TEST-FRAME",
    with_index: bool = True,
) -> str:
    """Write a single-logical-file DLIS with DEPT + GR channels."""
    if depths is None:
        depths = np.arange(100.0, 105.0, 0.5)
    values = np.linspace(gr_start, gr_stop, len(depths))
    dlis_file = DLISFile()
    logical_file = dlis_file.add_logical_file(fh_id="TEST-FILE")
    logical_file.add_origin("TEST-ORIGIN", company=company, well_name=well)
    ch_depth = logical_file.add_channel("DEPT", data=np.asarray(depths, dtype=np.float64), units="m")
    ch_gr = logical_file.add_channel("GR", data=np.asarray(values, dtype=np.float64), units="gAPI")
    if with_index:
        logical_file.add_frame(frame, channels=[ch_depth, ch_gr], index_type="BOREHOLE-DEPTH")
    else:
        logical_file.add_frame(frame, channels=[ch_depth, ch_gr])
    dlis_file.write(str(path), input_chunk_size=128)
    return str(path)


def write_two_frame_dlis(path) -> str:
    """One logical file, two depth-indexed frames sharing one depth array."""
    depths = np.arange(100.0, 103.0, 0.5)
    dlis_file = DLISFile()
    logical_file = dlis_file.add_logical_file(fh_id="TWO-FRAME")
    logical_file.add_origin("TEST-ORIGIN", company="ClastOS", well_name="TEST-WELL")
    ch_depth = logical_file.add_channel("DEPT", data=depths, units="m")
    ch_gr = logical_file.add_channel("GR", data=np.linspace(10.0, 50.0, len(depths)), units="gAPI")
    ch_depth2 = logical_file.add_channel("DEPT2", data=depths, units="m")
    ch_dt = logical_file.add_channel("DT", data=np.linspace(140.0, 60.0, len(depths)), units="us/ft")
    logical_file.add_frame("FRAME-A", channels=[ch_depth, ch_gr], index_type="BOREHOLE-DEPTH")
    logical_file.add_frame("FRAME-B", channels=[ch_depth2, ch_dt], index_type="BOREHOLE-DEPTH")
    dlis_file.write(str(path), input_chunk_size=128)
    return str(path)


def write_indexless_frame_dlis(path) -> str:
    """One logical file: FRAME-A is depth-indexed, FRAME-B has no index."""
    depths = np.arange(100.0, 103.0, 0.5)
    dlis_file = DLISFile()
    logical_file = dlis_file.add_logical_file(fh_id="MIXED-FRAME")
    logical_file.add_origin("TEST-ORIGIN", company="ClastOS", well_name="TEST-WELL")
    ch_depth = logical_file.add_channel("DEPT", data=depths, units="m")
    ch_gr = logical_file.add_channel("GR", data=np.linspace(10.0, 50.0, len(depths)), units="gAPI")
    ch_time = logical_file.add_channel("TIME", data=np.linspace(0.0, 1.0, len(depths)), units="s")
    ch_dt = logical_file.add_channel("DT", data=np.linspace(140.0, 60.0, len(depths)), units="us/ft")
    logical_file.add_frame("FRAME-A", channels=[ch_depth, ch_gr], index_type="BOREHOLE-DEPTH")
    logical_file.add_frame("FRAME-B", channels=[ch_time, ch_dt])
    dlis_file.write(str(path), input_chunk_size=128)
    return str(path)


def write_waveform_dlis(path, *, levels: int = 8, width: int = 32) -> str:
    """One depth-indexed frame carrying scalar channels plus array channels.

    DEPT descends, so every reader must sort by depth; WFA3_MONO is an int16
    trace array and FARR a float64 parameter array — the multi-sample channels
    the generic curve loader hands to the waveform store. dliswriter writes
    per-level arrays as one flat sample row (dimension [width]), which dlisio
    reads back as (levels, width).
    """
    depths = np.arange(100.0 + 0.5 * (levels - 1), 100.0 - 0.25, -0.5)
    waves = (np.arange(levels * width, dtype=np.int16) - 1000).reshape(levels, width)
    farr = np.linspace(-1.0, 1.0, levels * 4).reshape(levels, 4)
    dlis_file = DLISFile()
    logical_file = dlis_file.add_logical_file(fh_id="WAVE-FRAME")
    logical_file.add_origin("TEST-ORIGIN", company="ClastOS", well_name="WF-WELL")
    ch_depth = logical_file.add_channel("DEPT", data=depths.astype(np.float64), units="m")
    ch_gr = logical_file.add_channel(
        "GR", data=np.linspace(10.0, 50.0, levels), units="gAPI"
    )
    ch_wave = logical_file.add_channel("WFA3_MONO", data=waves, cast_dtype=np.int16)
    ch_farr = logical_file.add_channel("FARR", data=farr, cast_dtype=np.float64)
    logical_file.add_frame(
        "60B", channels=[ch_depth, ch_gr, ch_wave, ch_farr],
        index_type="BOREHOLE-DEPTH",
    )
    dlis_file.write(str(path), input_chunk_size=128)
    return str(path)


def write_two_logical_file_dlis(path) -> str:
    """Two logical files (two wells) in one physical DLIS file."""
    dlis_file = DLISFile()
    for pos, well in enumerate(("WELL-A", "WELL-B")):
        depths = np.arange(100.0 + pos * 10.0, 105.0 + pos * 10.0, 0.5)
        logical_file = dlis_file.add_logical_file(fh_id=f"FILE-{pos}")
        origin = logical_file.add_origin(
            f"ORIGIN-{pos}", company="ClastOS", well_name=well, set_name=f"ORIGIN-{pos}"
        )
        origin.file_id.value = f"FILE-{pos}"
        ch_depth = logical_file.add_channel(
            "DEPT", data=depths, units="m", set_name=f"CHANNEL-{pos}"
        )
        ch_gr = logical_file.add_channel(
            "GR", data=np.linspace(10.0, 90.0, len(depths)), units="gAPI",
            set_name=f"CHANNEL-{pos}",
        )
        logical_file.add_frame(
            f"FRAME-{pos}", channels=[ch_depth, ch_gr],
            index_type="BOREHOLE-DEPTH", set_name=f"FRAME-{pos}",
        )
    dlis_file.write(str(path), input_chunk_size=128)
    return str(path)
