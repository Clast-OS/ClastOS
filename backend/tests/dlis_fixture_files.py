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
