"""Acoustic waveform processing — pure scientific computation.

No FastAPI, no database, no project IO, no file reads. numpy only.

The slowness-time-coherence (STC) estimator here is a faithful port of the
validated standalone pipeline in ``PINN/Acoustic_Processing``:

``build_main_stc_RT_fast.py`` is a bit-identical speed rewrite of
``build_main_stc_RT.py`` (validated with ``np.array_equal`` on real data), and
this package preserves both the arithmetic and the floating-point operation
order. The tests assert bit-identity against a verbatim transcription of the
original loop kernel, so "close enough" is never an option.

Layout:

- :mod:`params` — tool geometry and processing parameters (pure data)
- :mod:`stc`    — FIR bandpass, filter, shift-plan cache, STC kernel
- :mod:`modes`  — receiver mode (R) and transmitter mode (T) stacking
- :mod:`picks`  — peak picking, physics gates, depth tracking
"""
from .modes import receiver_map, shot_indices, transmitter_stack
from .params import SONICSCANNER_SP_M, AcousticGeometry, STCParams
from .picks import pick_p, track
from .stc import STCEngine, fir, filt, anchor_r7, reduce_map

__all__ = [
    "SONICSCANNER_SP_M",
    "AcousticGeometry",
    "STCParams",
    "STCEngine",
    "anchor_r7",
    "filt",
    "fir",
    "pick_p",
    "receiver_map",
    "reduce_map",
    "shot_indices",
    "track",
    "transmitter_stack",
]
