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
from .modes import (
    receiver_map,
    sheared_start,
    shot_indices,
    transmitter_stack,
    transmitter_synthetic_stack,
    usable_shots,
)
from .mstc import (
    DEFAULT_NRSA,
    DEFAULT_START_RX_INDEX,
    NRSA_CHOICES,
    NRSA_COUNTS,
    NRSA_FULL,
    SONICSCANNER_N_RECEIVERS,
    SONICSCANNER_PITCH_M,
    SONICSCANNER_REFERENCE_INDEX,
    SONICSCANNER_REFERENCE_RECEIVER,
    MstcBoundaryError,
    MstcConfig,
    MstcConfigError,
    MstcError,
    MstcGather,
    MstcStack,
    MstcInputError,
    MstcMode,
    MstcWaveformSet,
    NrsaChoice,
    default_spacing_m,
    gather_mstc_matrix,
    gather_mstc_stack,
    parse_nrsa,
)
from .params import SONICSCANNER_SP_M, AcousticGeometry, STCParams
from .picks import pick_p, track
from .stc import STCEngine, fir, filt, anchor_r7, reduce_map

__all__ = [
    "DEFAULT_NRSA",
    "DEFAULT_START_RX_INDEX",
    "NRSA_CHOICES",
    "NRSA_COUNTS",
    "NRSA_FULL",
    "SONICSCANNER_N_RECEIVERS",
    "SONICSCANNER_PITCH_M",
    "SONICSCANNER_REFERENCE_INDEX",
    "SONICSCANNER_REFERENCE_RECEIVER",
    "SONICSCANNER_SP_M",
    "AcousticGeometry",
    "MstcBoundaryError",
    "MstcConfig",
    "MstcConfigError",
    "MstcError",
    "MstcGather",
    "MstcStack",
    "MstcInputError",
    "MstcMode",
    "MstcWaveformSet",
    "NrsaChoice",
    "STCParams",
    "STCEngine",
    "anchor_r7",
    "default_spacing_m",
    "filt",
    "fir",
    "gather_mstc_matrix",
    "gather_mstc_stack",
    "parse_nrsa",
    "pick_p",
    "receiver_map",
    "reduce_map",
    "shot_indices",
    "sheared_start",
    "track",
    "transmitter_stack",
    "transmitter_synthetic_stack",
    "usable_shots",
]
