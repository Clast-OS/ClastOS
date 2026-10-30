"""SonicScanner tool geometry and STC processing parameters.

Pure data: no IO, no database, no side effects. Every derived grid is computed
here so the kernel and the picker never disagree about what the slowness axis
is.

Defaults reproduce ``build_main_stc_RT_fast.py:79-126`` exactly. Changing a
default is a processing-behaviour change and must move the golden fixtures
with it (``backend/tests/test_petrophysics_acoustic_stc.py``).
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

# SonicScanner receiver positions in metres, measured from the transmitter.
# Negative = below the source. Thirteen monopole receivers on a 0.5 ft pitch.
# Source: build_main_stc_RT_fast.py:80-82 (the vendor tool table).
SONICSCANNER_SP_M = np.array(
    [
        -3.285740, -3.438140, -3.590540, -3.742940, -3.895340, -4.047740,
        -4.200140, -4.352540, -4.504940, -4.657340, -4.809740, -4.962140,
        -5.114540,
    ],
    dtype=float,
)

FT_PER_M = 3.28084


@dataclass
class AcousticGeometry:
    """Receiver-array geometry.

    ``sp_m`` holds the source-to-receiver offsets in metres (sign is dropped:
    only the standoff matters for moveout). ``ref_receiver`` is the anchor used
    for the transmitter-mode alignment and for the intercept-time reference.
    """

    sp_m: np.ndarray = field(default_factory=lambda: SONICSCANNER_SP_M.copy())
    dt_us: float = 10.0
    n_samples: int = 512
    ref_receiver: int = 6
    dz_ft: float = 0.5

    # -- derived ---------------------------------------------------------
    @property
    def n_receivers(self) -> int:
        return int(self.sp_m.size)

    @property
    def z_ft(self) -> np.ndarray:
        """Source-to-receiver distance in feet (positive, shallowest first)."""
        return np.abs(np.asarray(self.sp_m, dtype=float)) * FT_PER_M

    @property
    def rel_rx(self) -> np.ndarray:
        """Receiver offset relative to receiver 0, in feet."""
        z = self.z_ft
        return z - z[0]

    @property
    def zref_ft(self) -> float:
        """Intercept-time reference: source-to-receiver-0 standoff."""
        return float(self.z_ft[0])

    @property
    def rx_mid_ft(self) -> float:
        return float(self.z_ft[self.ref_receiver])

    @property
    def sample_rate_hz(self) -> float:
        return 1.0e6 / float(self.dt_us)

    def validate(self) -> None:
        if self.dt_us <= 0:
            raise ValueError("The sample interval must be positive.")
        if self.n_samples < 16:
            raise ValueError("The waveform needs at least 16 samples.")
        if self.n_receivers < 2:
            raise ValueError("The receiver array needs at least two receivers.")
        if not 0 <= self.ref_receiver < self.n_receivers:
            raise ValueError(
                f"Reference receiver {self.ref_receiver} is outside the array "
                f"of {self.n_receivers} receivers."
            )
        if not np.all(np.isfinite(self.sp_m)):
            raise ValueError("Receiver offsets must be finite numbers.")


@dataclass
class STCParams:
    """STC estimation and pick-gating parameters.

    Every field name matches the standalone pipeline so a reviewer can diff
    them one-to-one against ``build_main_stc_RT_fast.py``.
    """

    # Filter
    filt_len: int = 69
    f_lo: float = 3000.0
    f_hi: float = 16101.5

    # Coherence estimation
    nrsa: int = 7
    win_us: float = 351.0

    # Slowness grid (us/ft)
    s_min: float = 30.0
    s_max: float = 500.0
    s_step: float = 2.0

    # Time grid (us)
    t_min: float = 540.0
    t_max: float = 5184.0
    t_step: float = 108.0

    # Head-wave search band
    sb_w: float = 2960.0
    sb_off: float = 360.0

    # Picking
    s_w: float = 20.0
    coh_thr: float = 0.35
    p_lo: float = 40.0
    p_hi: float = 200.0
    s_lo: float = 200.0
    s_hi: float = 500.0
    mud_dt: float = 200.0
    t0_min: float = -300.0
    t0_max: float = 1000.0

    # QC only (never feeds a pick)
    rt_tol: float = 8.0
    vr_lo: float = 1.4
    vr_hi: float = 3.5

    # Legacy persisted transmitter-window field.  Figure 55 uses ``nrsa`` as
    # its transmitter-position count; Sonic Lab keeps this mirror in sync for
    # older saved configurations.
    nshots: int = 7

    # -- derived ---------------------------------------------------------
    @property
    def slowness(self) -> np.ndarray:
        return np.arange(self.s_min, self.s_max + 1e-9, self.s_step)

    @property
    def times(self) -> np.ndarray:
        return np.arange(self.t_min, self.t_max + 1e-9, self.t_step)

    def win_samples_for(self, geometry: AcousticGeometry) -> int:
        return int(round(self.win_us / geometry.dt_us))

    def inband(self) -> np.ndarray:
        """Boolean mask over the time axis for the head-wave search band."""
        band_lo = self.t_min + self.sb_off
        band_hi = band_lo + self.sb_w
        ti = self.times
        return (ti >= band_lo) & (ti <= band_hi)

    def window_indices(self, geometry: AcousticGeometry) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """(i0, i1, window_ok) sample indices for the time grid."""
        seg = geometry.n_samples
        win = self.win_samples_for(geometry)
        i0 = np.array([int(round(t / geometry.dt_us)) for t in self.times], dtype=np.int64)
        i1 = np.minimum(seg, i0 + win)
        ok = (i1 - i0) >= 4
        i0 = np.minimum(i0, seg)
        return i0, i1, ok

    def validate(self, geometry: AcousticGeometry) -> None:
        if self.nrsa < 3 or self.nrsa > 13 or self.nrsa % 2 == 0:
            raise ValueError(
                f"The receiver subarray must be an odd number of receivers "
                f"between 3 and 13 (got {self.nrsa})."
            )
        if self.nrsa > geometry.n_receivers:
            raise ValueError(
                f"The STC subarray ({self.nrsa}) is larger than the receiver "
                f"array ({geometry.n_receivers})."
            )
        if self.s_step <= 0 or self.s_max <= self.s_min:
            raise ValueError("The slowness grid needs s_max > s_min and a positive step.")
        if self.t_step <= 0 or self.t_max <= self.t_min:
            raise ValueError("The time grid needs t_max > t_min and a positive step.")
        if self.win_us <= 0:
            raise ValueError("The coherence window must be positive.")
        if not 0.0 <= self.coh_thr <= 1.0:
            raise ValueError("The coherence threshold must be between 0 and 1.")
        if self.f_lo >= self.f_hi:
            raise ValueError("The band-pass low corner must be below the high corner.")
        nyquist = geometry.sample_rate_hz / 2.0
        if self.f_hi >= nyquist:
            raise ValueError(
                f"The band-pass high corner ({self.f_hi:.0f} Hz) must stay below "
                f"the Nyquist frequency ({nyquist:.0f} Hz)."
            )
        if self.p_lo >= self.s_lo:
            raise ValueError("The P band must sit below the S band.")
        if self.t0_min >= self.t0_max:
            raise ValueError("The intercept-time window is inverted.")
        if self.nshots < 1 or self.nshots > 13 or self.nshots % 2 == 0:
            raise ValueError(
                f"The transmitter stack must be an odd number of levels between "
                f"1 and 13; 1 turns the shot stacking off (got {self.nshots})."
            )
