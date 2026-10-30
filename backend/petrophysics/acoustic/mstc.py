"""MSTC data-array gathering for the SLB SonicScanner.

This is the data-array layer under multi-shot slowness-time coherence (MSTC).
It does not filter, pick, or estimate coherence. It selects the exact waveforms
an STC kernel should consume and computes the depth the result belongs to.

Geometry
--------
SonicScanner has 13 receivers (R1..R13) on a 0.1524 m (6 in) pitch. R7 is the
reference receiver used for first-break anchoring. ``SONICSCANNER_SP_M`` is the
vendor transmitter-to-receiver spacing table; the sign is kept exactly as the
vendor supplies it, including in ``z_out``.

Modes
-----
**R-Mode (receiver)** — one transmitter firing at depth ``D``. The caller picks
a contiguous ``NRSA`` sub-array ``[R_start, R_start + NRSA - 1]``. Rows are the
physical receivers in that sub-array::

    matrix[i] = waveforms[depth_index, R_start + i - 1, :]

    z_out = D + spacing[R_mid]

where ``R_mid = R_start + floor(NRSA / 2)`` is the 1-based midpoint receiver.

**T-Mode (transmitter / synthetic aperture)** — ``NRSA`` consecutive firings
around ``D``. As the tool advances one depth level, the receiver trajectory
advances one receiver index, so every row observes the same formation-relative
receiver coordinate while the transmitter moves::

    offsets = o = -k_mid ... +k_mid
    matrix[i] = waveforms[depth_index + o, R_start + i - 1, :]

    z_out = (D_first + D_last) / 2

This is the diagonal of the ``(NRSA levels x NRSA receivers)`` block — the
midpoint trace of each sheared ``NRSA`` window. That is the gather which turns
tool translation into a synthetic transmitter aperture. The construction
assumes one receiver pitch per depth level (0.1524 m on SonicScanner); under
another sampling it is the nearest formation-relative trajectory, and the
actual ``depths_m`` still drive ``z_out`` and the offset axis.

Boundary policy
---------------
A full T-mode aperture needs ``k_mid`` levels on both sides of ``depth_index``.
This module never pads or repeats shots: either would bias coherence. It raises
:class:`MstcBoundaryError` instead. Use
:meth:`MstcConfig.valid_depth_indices` to enumerate safe output depths.

Units
-----
Depths and spacings are metres. ``MstcGather.relative_offsets_ft`` is the
aperture axis in feet for :class:`~petrophysics.acoustic.stc.STCEngine`, whose
slowness grid is µs/ft.

All public receiver indices are **1-based** (R1..R13). Array indexing is
0-based internally.

Example
-------
.. code-block:: python

    volume = MstcWaveformSet(cache.waveforms, cache.depth_m, cache.sp_m)
    config = MstcConfig(mode="T-Mode", nrsa="Full")
    matrix, z_out = config.gather(volume, depth_index=120)
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from enum import Enum
from typing import Iterator

import numpy as np

from .params import FT_PER_M, SONICSCANNER_SP_M

# --------------------------------------------------------------------------
# Tool constants
# --------------------------------------------------------------------------

SONICSCANNER_N_RECEIVERS = 13
SONICSCANNER_REFERENCE_RECEIVER = 7  # 1-based R7
SONICSCANNER_REFERENCE_INDEX = SONICSCANNER_REFERENCE_RECEIVER - 1  # 0-based
SONICSCANNER_PITCH_M = 0.1524  # 6 inches

NRSA_FULL = SONICSCANNER_N_RECEIVERS
NRSA_COUNTS: tuple[int, ...] = (3, 5, 7, 9, 11, 13)
NRSA_CHOICES: tuple[int | str, ...] = (3, 5, 7, 9, 11, "Full")
DEFAULT_NRSA = 7
DEFAULT_START_RX_INDEX = 1

# Public type alias: an integer count or the user-facing "Full" label.
NrsaChoice = int | str


# --------------------------------------------------------------------------
# Errors
# --------------------------------------------------------------------------


class MstcError(ValueError):
    """Base class for plain-English MSTC configuration/input failures."""


class MstcConfigError(MstcError):
    """The requested mode, NRSA, or receiver window is not valid."""


class MstcInputError(MstcError):
    """The waveform set or the selected depth cannot satisfy the request."""


class MstcBoundaryError(MstcError):
    """A full aperture does not fit inside the logged depth interval."""


# --------------------------------------------------------------------------
# Configuration controller
# --------------------------------------------------------------------------


class MstcMode(str, Enum):
    """The two MSTC acquisition modes."""

    RECEIVER = "R-Mode"
    TRANSMITTER = "T-Mode"

    @classmethod
    def parse(cls, value: "MstcMode | str") -> "MstcMode":
        """Normalise ``R`` / ``T`` aliases to the canonical mode label."""
        if isinstance(value, cls):
            return value
        if not isinstance(value, str):
            raise MstcConfigError(
                f"Mode must be 'R-Mode' or 'T-Mode' (got {value!r})."
            )
        key = "".join(ch for ch in value.lower() if ch.isalnum())
        aliases = {
            "r": cls.RECEIVER,
            "rmode": cls.RECEIVER,
            "receiver": cls.RECEIVER,
            "receivermode": cls.RECEIVER,
            "t": cls.TRANSMITTER,
            "tmode": cls.TRANSMITTER,
            "transmitter": cls.TRANSMITTER,
            "transmittermode": cls.TRANSMITTER,
        }
        try:
            return aliases[key]
        except KeyError as exc:
            raise MstcConfigError(
                f"Mode must be 'R-Mode' or 'T-Mode' (got {value!r})."
            ) from exc

    @property
    def short(self) -> str:
        """``"R"`` or ``"T"`` for compact labels and logging."""
        return "R" if self is MstcMode.RECEIVER else "T"


def parse_nrsa(value: NrsaChoice, *, n_receivers: int = SONICSCANNER_N_RECEIVERS) -> int:
    """Resolve a user NRSA choice to an odd receiver count.

    ``"Full"`` means the entire physical receiver array, so it resolves to
    ``n_receivers`` (13 on a SonicScanner). Integer choices must be odd and in
    the supported 3–13 range. Numeric strings (``"7"``) are accepted because
    form values often arrive as strings.
    """
    count = _as_int(n_receivers, "n_receivers")
    if count < 3:
        raise MstcConfigError(
            f"The receiver array needs at least three receivers (got {count})."
        )

    if isinstance(value, str):
        text = value.strip()
        if text.lower() == "full":
            resolved = count
        else:
            try:
                resolved = int(text)
            except ValueError as exc:
                raise MstcConfigError(
                    f"NRSA must be 3, 5, 7, 9, 11, or 'Full' (got {value!r})."
                ) from exc
    elif isinstance(value, (int, np.integer)) and not isinstance(value, bool):
        resolved = int(value)
    elif isinstance(value, (float, np.floating)) and float(value).is_integer():
        resolved = int(value)
    else:
        raise MstcConfigError(
            f"NRSA must be 3, 5, 7, 9, 11, or 'Full' (got {value!r})."
        )

    if resolved < 3 or resolved > 13 or resolved % 2 == 0:
        raise MstcConfigError(
            f"NRSA must be an odd receiver count between 3 and 13 "
            f"(got {resolved}); use 3, 5, 7, 9, 11, or 'Full'."
        )
    if resolved > count:
        raise MstcConfigError(
            f"NRSA={resolved} does not fit a {count}-receiver array."
        )
    return resolved


@dataclass(frozen=True)
class MstcConfig:
    """Immutable configuration controller for MSTC gathering.

    Every ``with_*``/``select`` call validates the complete combination and
    returns a new config, so a UI can change NRSA, mode, and start receiver
    without ever leaving the object in an invalid state.

    Parameters
    ----------
    mode:
        ``"R-Mode"`` or ``"T-Mode"`` (short ``"R"``/``"T"`` aliases accepted).
    nrsa:
        Receiver count in the sub-array: 3, 5, 7, 9, 11, or ``"Full"``.
        ``"Full"`` resolves to ``n_receivers`` (13 for a SonicScanner).
    start_rx_index:
        1-based first receiver of the sub-array. Must be in
        ``1 .. n_receivers - NRSA + 1``.
    n_receivers:
        Physical receiver count. The default is the SonicScanner's 13; a
        custom geometry can be described explicitly.
    """

    mode: MstcMode | str = MstcMode.RECEIVER
    nrsa: NrsaChoice = DEFAULT_NRSA
    start_rx_index: int = DEFAULT_START_RX_INDEX
    n_receivers: int = SONICSCANNER_N_RECEIVERS

    def __post_init__(self) -> None:
        count = _as_int(self.n_receivers, "n_receivers")
        if count < 3:
            raise MstcConfigError(
                f"The receiver array needs at least three receivers (got {count})."
            )
        resolved = parse_nrsa(self.nrsa, n_receivers=count)
        start = _as_int(self.start_rx_index, "start_rx_index")
        max_start = count - resolved + 1
        if not 1 <= start <= max_start:
            raise MstcConfigError(
                f"start_rx_index must be between 1 and {max_start} for "
                f"NRSA={resolved} on a {count}-receiver array (got {start})."
            )
        object.__setattr__(self, "mode", MstcMode.parse(self.mode))
        object.__setattr__(self, "nrsa", resolved)
        object.__setattr__(self, "start_rx_index", start)
        object.__setattr__(self, "n_receivers", count)

    # -- derived geometry ------------------------------------------------
    @property
    def nrsa_count(self) -> int:
        """Resolved NRSA as an integer receiver count."""
        return int(self.nrsa)

    @property
    def nrsa_label(self) -> str:
        """``"Full"`` when NRSA spans the whole array, otherwise the count."""
        return "Full" if self.nrsa == self.n_receivers else str(self.nrsa)

    @property
    def k_mid(self) -> int:
        """Center index offset ``floor(NRSA / 2)``."""
        return self.nrsa_count // 2

    @property
    def max_start_rx_index(self) -> int:
        """Largest valid 1-based start receiver for this NRSA."""
        return self.n_receivers - self.nrsa_count + 1

    @property
    def receiver_window(self) -> tuple[int, int]:
        """Inclusive 1-based receiver window ``(first, last)``."""
        return self.start_rx_index, self.start_rx_index + self.nrsa_count - 1

    # -- dynamic selection ----------------------------------------------
    def with_mode(self, mode: MstcMode | str) -> "MstcConfig":
        """Return a copy configured for ``mode``."""
        return replace(self, mode=mode)

    def with_nrsa(self, nrsa: NrsaChoice) -> "MstcConfig":
        """Return a copy configured for ``nrsa``.

        The current ``start_rx_index`` is revalidated; choosing ``"Full"``
        while the start is off-center raises instead of silently clamping.
        """
        return replace(self, nrsa=nrsa)

    def with_start_rx_index(self, start_rx_index: int) -> "MstcConfig":
        """Return a copy configured for a new 1-based start receiver."""
        return replace(self, start_rx_index=start_rx_index)

    def select(
        self,
        *,
        mode: MstcMode | str | None = None,
        nrsa: NrsaChoice | None = None,
        start_rx_index: int | None = None,
    ) -> "MstcConfig":
        """Apply any subset of the three user choices in one validated update."""
        return replace(
            self,
            mode=self.mode if mode is None else mode,
            nrsa=self.nrsa if nrsa is None else nrsa,
            start_rx_index=(
                self.start_rx_index if start_rx_index is None else start_rx_index
            ),
        )

    # -- depth availability ---------------------------------------------
    def valid_depth_indices(self, n_levels: int) -> range:
        """Output depth indices that can produce a complete gather.

        Receiver mode can run at every level. Transmitter mode needs
        ``k_mid`` levels on both sides, so near the top and bottom of the log
        it has no complete aperture.
        """
        n = _as_int(n_levels, "n_levels")
        if n <= 0:
            return range(0)
        if self.mode is MstcMode.RECEIVER:
            return range(n)
        lo = self.k_mid
        hi = n - 1 - self.k_mid
        return range(lo, hi + 1) if hi >= lo else range(0)

    def is_depth_available(self, depth_index: int, n_levels: int) -> bool:
        """Whether ``depth_index`` is inside :meth:`valid_depth_indices`."""
        return depth_index in self.valid_depth_indices(n_levels)

    # -- gathering -------------------------------------------------------
    def gather(
        self,
        waveforms: "MstcWaveformSet | np.ndarray",
        *,
        depth_index: int | None = None,
    ) -> "MstcGather":
        """Gather using this configuration's mode, NRSA, and start receiver."""
        volume = _coerce_waveform_set(waveforms)
        if volume.n_receivers != self.n_receivers:
            raise MstcConfigError(
                f"This configuration targets {self.n_receivers} receivers but "
                f"the waveform set has {volume.n_receivers}."
            )
        return gather_mstc_matrix(
            volume,
            self.mode,
            self.nrsa,
            self.start_rx_index,
            depth_index=depth_index,
        )


# --------------------------------------------------------------------------
# Input and output containers
# --------------------------------------------------------------------------


@dataclass(frozen=True, eq=False)
class MstcWaveformSet:
    """Waveforms plus the depth axis and receiver geometry they were shot on.

    ``data`` is ``(n_levels, n_receivers, n_samples)``. A single firing may be
    passed as ``(n_receivers, n_samples)``; it is lifted to one level. The
    array is held by reference, so a memory-mapped cache is not copied; every
    gather still returns an independent matrix.

    ``depths_m`` is the ascending depth of every firing level. When omitted, a
    relative axis starting at zero with the SonicScanner 0.1524 m pitch is
    generated, which is convenient for synthetic tests but not a substitute
    for real log depths.

    ``spacing_m`` is the signed transmitter-to-receiver table. When omitted it
    is the vendor SonicScanner table for 13 receivers, or a pitch-spaced table
    anchored at the vendor's deepest receiver for another count.

    ``center_index`` is the default output level for calls that do not pass
    ``depth_index``. A windowed gather can set it explicitly; a full-log set
    should leave it ``None`` and always pass ``depth_index``.
    """

    data: np.ndarray
    depths_m: np.ndarray | None = None
    spacing_m: np.ndarray | None = None
    center_index: int | None = None

    def __post_init__(self) -> None:
        data = np.asarray(self.data)
        if data.ndim == 2:
            data = data[np.newaxis, ...]
        if data.ndim != 3:
            raise MstcInputError(
                f"Waveforms must be (levels, receivers, samples) or "
                f"(receivers, samples); got shape {data.shape}."
            )
        n_levels, n_receivers, n_samples = data.shape
        if min(n_levels, n_receivers, n_samples) < 1:
            raise MstcInputError(
                f"Waveforms cannot be empty (got shape {data.shape})."
            )
        if not np.issubdtype(data.dtype, np.number) or np.iscomplexobj(data):
            raise MstcInputError(
                f"Waveforms must be real numeric samples (got dtype {data.dtype})."
            )
        object.__setattr__(self, "data", data)

        depths = self.depths_m
        if depths is None:
            depths = np.arange(n_levels, dtype=float) * SONICSCANNER_PITCH_M
        else:
            depths = np.asarray(depths, dtype=float)
            if depths.ndim != 1:
                raise MstcInputError("depths_m must be a one-dimensional array.")
            if depths.size != n_levels:
                raise MstcInputError(
                    f"depths_m has {depths.size} entries but the waveform set "
                    f"has {n_levels} levels."
                )
        if not np.all(np.isfinite(depths)):
            raise MstcInputError("depths_m must contain only finite depths.")
        if n_levels > 1 and not np.all(np.diff(depths) > 0):
            raise MstcInputError(
                "depths_m must be strictly ascending (shallow to deep)."
            )
        object.__setattr__(self, "depths_m", depths)

        spacing = self.spacing_m
        if spacing is None:
            spacing = default_spacing_m(n_receivers)
        else:
            spacing = np.asarray(spacing, dtype=float)
            if spacing.ndim != 1:
                raise MstcInputError("spacing_m must be a one-dimensional array.")
            if spacing.size != n_receivers:
                raise MstcInputError(
                    f"spacing_m has {spacing.size} entries but the waveform set "
                    f"has {n_receivers} receivers."
                )
        if not np.all(np.isfinite(spacing)):
            raise MstcInputError("spacing_m must contain only finite offsets.")
        if n_receivers > 1:
            step = np.diff(spacing)
            if np.any(step == 0) or not (np.all(step > 0) or np.all(step < 0)):
                raise MstcInputError(
                    "spacing_m must list the receivers in physical order "
                    "(strictly increasing or strictly decreasing offsets)."
                )
        object.__setattr__(self, "spacing_m", spacing)

        if self.center_index is not None:
            center = _as_int(self.center_index, "center_index")
            if not 0 <= center < n_levels:
                raise MstcInputError(
                    f"center_index {center} is outside the waveform set's "
                    f"{n_levels} levels (valid 0..{n_levels - 1})."
                )
            object.__setattr__(self, "center_index", center)

    # -- convenience -----------------------------------------------------
    @classmethod
    def single_shot(
        cls,
        gather: np.ndarray,
        *,
        depth_m: float = 0.0,
        spacing_m: np.ndarray | None = None,
    ) -> "MstcWaveformSet":
        """Wrap one ``(receivers, samples)`` firing at a known depth."""
        return cls(
            np.asarray(gather)[np.newaxis, ...],
            depths_m=np.asarray([float(depth_m)], dtype=float),
            spacing_m=spacing_m,
            center_index=0,
        )

    @property
    def n_levels(self) -> int:
        return int(self.data.shape[0])

    @property
    def n_receivers(self) -> int:
        return int(self.data.shape[1])

    @property
    def n_samples(self) -> int:
        return int(self.data.shape[2])

    @property
    def shape(self) -> tuple[int, int, int]:
        return int(self.data.shape[0]), int(self.data.shape[1]), int(self.data.shape[2])

    def index_of_depth(self, depth_m: float, *, atol: float = 1e-6) -> int:
        """Return the level whose depth matches ``depth_m`` within ``atol``."""
        depth = float(depth_m)
        if not np.isfinite(depth):
            raise MstcInputError("The requested depth must be a finite number.")
        insertion = int(np.searchsorted(self.depths_m, depth, side="left"))
        candidates = [
            index
            for index in (insertion - 1, insertion)
            if 0 <= index < self.n_levels
        ]
        best = min(candidates, key=lambda index: abs(self.depths_m[index] - depth))
        if abs(self.depths_m[best] - depth) > atol:
            raise MstcInputError(
                f"Depth {depth:.4f} m is not on this waveform set's depth axis "
                f"(closest level is {self.depths_m[best]:.4f} m)."
            )
        return int(best)


@dataclass(frozen=True, eq=False)
class MstcGather:
    """One MSTC-ready waveform matrix and its depth reference.

    ``matrix`` has shape ``(NRSA, n_samples)``, ready for
    ``STCEngine.stc_map(matrix, 0, nrsa, gather.relative_offsets_ft)``.
    ``z_out_m`` is the output reference depth from the mode's rule. It can
    also be unpacked positionally::

        matrix, z_out_m = gather_mstc_matrix(...)

    ``relative_offsets_m`` is the aperture axis measured from row 0:
    receiver separation in R-mode, firing-depth separation in T-mode. Use
    ``relative_offsets_ft`` with the µs/ft STC kernel.
    """

    matrix: np.ndarray
    z_out_m: float
    mode: MstcMode
    nrsa: int
    start_rx_index: int
    receiver_indices: tuple[int, ...]
    firing_depths_m: np.ndarray
    relative_offsets_m: np.ndarray

    def __post_init__(self) -> None:
        matrix = np.asarray(self.matrix)
        if matrix.ndim != 2:
            raise MstcInputError(
                f"The MSTC matrix must be two-dimensional (got shape {matrix.shape})."
            )
        if matrix.shape[0] != int(self.nrsa):
            raise MstcInputError(
                f"The MSTC matrix has {matrix.shape[0]} rows but NRSA is {self.nrsa}."
            )
        if matrix.shape[1] < 1:
            raise MstcInputError("The MSTC matrix needs at least one sample.")
        offsets = np.asarray(self.relative_offsets_m, dtype=float)
        if offsets.shape != (int(self.nrsa),):
            raise MstcInputError(
                f"relative_offsets_m must have one entry per NRSA row "
                f"({self.nrsa}); got shape {offsets.shape}."
            )
        if not np.all(np.isfinite(offsets)):
            raise MstcInputError("relative_offsets_m must be finite.")
        if len(self.receiver_indices) != int(self.nrsa):
            raise MstcInputError(
                f"receiver_indices has {len(self.receiver_indices)} entries "
                f"but NRSA is {self.nrsa}."
            )
        firing_depths = np.asarray(self.firing_depths_m, dtype=float)
        if firing_depths.shape != (int(self.nrsa),):
            raise MstcInputError(
                f"firing_depths_m must have one entry per NRSA row "
                f"({self.nrsa}); got shape {firing_depths.shape}."
            )
        z_out = float(self.z_out_m)
        if not np.isfinite(z_out):
            raise MstcInputError("z_out_m must be a finite depth.")
        object.__setattr__(self, "matrix", matrix)
        object.__setattr__(self, "z_out_m", z_out)
        object.__setattr__(self, "relative_offsets_m", offsets)
        object.__setattr__(self, "firing_depths_m", firing_depths)

    @property
    def z_out(self) -> float:
        """Alias for ``z_out_m`` (the task's ``z_out``)."""
        return self.z_out_m

    @property
    def shape(self) -> tuple[int, int]:
        return int(self.matrix.shape[0]), int(self.matrix.shape[1])

    @property
    def n_samples(self) -> int:
        return int(self.matrix.shape[1])

    @property
    def relative_offsets_ft(self) -> np.ndarray:
        """Aperture offsets in feet, the unit the STC slowness grid expects."""
        return np.asarray(self.relative_offsets_m, dtype=float) * FT_PER_M

    def __iter__(self) -> Iterator[np.ndarray | float]:
        """Allow ``matrix, z_out = gather_mstc_matrix(...)`` unpacking."""
        yield self.matrix
        yield self.z_out_m


@dataclass(frozen=True, eq=False)
class MstcStack:
    """Complete NRSA × NRSA acquisition for one MSTC output depth.

    Both vendor schematics use NRSA tool positions, each contributing a
    contiguous NRSA-receiver sub-array. The STC caller computes one coherence
    surface per gather and averages the surfaces; reducing the stack to a
    single fixed receiver sub-array is incorrect.
    """

    gathers: tuple[MstcGather, ...]
    z_out_m: float
    mode: MstcMode
    nrsa: int
    center_depth_index: int

    def __post_init__(self) -> None:
        if len(self.gathers) != int(self.nrsa):
            raise MstcInputError(
                f"An NRSA={self.nrsa} MSTC stack needs {self.nrsa} tool positions; "
                f"got {len(self.gathers)}."
            )
        if any(gather.nrsa != int(self.nrsa) for gather in self.gathers):
            raise MstcInputError("Every MSTC stack gather must use the selected NRSA.")

    @property
    def measurement_count(self) -> int:
        """Raw trace measurements represented by this stack."""
        return int(self.nrsa) ** 2

    @property
    def receiver_subarrays(self) -> tuple[tuple[int, ...], ...]:
        return tuple(gather.receiver_indices for gather in self.gathers)

    @property
    def firing_depths_m(self) -> np.ndarray:
        return np.asarray([gather.firing_depths_m[0] for gather in self.gathers])


# --------------------------------------------------------------------------
# Geometry helpers
# --------------------------------------------------------------------------


def default_spacing_m(n_receivers: int = SONICSCANNER_N_RECEIVERS) -> np.ndarray:
    """A pitch-spaced transmitter-to-receiver table for ``n_receivers``.

    For 13 receivers this is exactly the vendor ``SONICSCANNER_SP_M`` table.
    Other counts are anchored at the vendor's deepest receiver and extended
    upward with the same 0.1524 m pitch, matching how the cache generalises
    the 13-receiver table.
    """
    count = _as_int(n_receivers, "n_receivers")
    if count < 1:
        raise MstcConfigError(f"n_receivers must be positive (got {count}).")
    if count == SONICSCANNER_N_RECEIVERS:
        # The vendor table carries rounding; the STC shift plan must see it
        # bit-for-bit, not a reconstructed copy of the same nominal pitch.
        return SONICSCANNER_SP_M.copy()
    return SONICSCANNER_SP_M[-1] + SONICSCANNER_PITCH_M * np.arange(
        count - 1, -1, -1, dtype=float
    )


def _as_int(value: object, name: str) -> int:
    """Coerce a whole-number input without accepting booleans or fractions."""
    if isinstance(value, bool):
        raise MstcConfigError(f"{name} must be a whole number (got {value!r}).")
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (float, np.floating)) and float(value).is_integer():
        return int(value)
    raise MstcConfigError(f"{name} must be a whole number (got {value!r}).")


def _coerce_waveform_set(waveforms: "MstcWaveformSet | np.ndarray") -> MstcWaveformSet:
    """Accept a prepared set or a raw 2-D/3-D waveform array."""
    if isinstance(waveforms, MstcWaveformSet):
        return waveforms
    data = np.asarray(waveforms)
    if data.ndim == 2:
        return MstcWaveformSet.single_shot(data)
    if data.ndim == 3:
        return MstcWaveformSet(data)
    raise MstcInputError(
        f"Waveforms must be a MstcWaveformSet, a (receivers, samples) array, or "
        f"a (levels, receivers, samples) array; got shape {data.shape}."
    )


# --------------------------------------------------------------------------
# Gathering
# --------------------------------------------------------------------------


def _resolve_center_index(
    volume: MstcWaveformSet,
    config: MstcConfig,
    depth_index: int | None,
) -> int:
    """Pick the output level, refusing to guess for a multi-level log."""
    if depth_index is not None:
        center = _as_int(depth_index, "depth_index")
    elif volume.center_index is not None:
        center = volume.center_index
    elif volume.n_levels == 1:
        center = 0
    elif config.mode is MstcMode.TRANSMITTER and volume.n_levels == config.nrsa:
        # A pre-cut window of exactly NRSA levels is centred by construction.
        center = config.k_mid
    else:
        raise MstcInputError(
            "Select the output depth with depth_index=... (or construct "
            "MstcWaveformSet(..., center_index=...)). A multi-level waveform "
            "set has no implicit firing depth."
        )
    if not 0 <= center < volume.n_levels:
        raise MstcBoundaryError(
            f"Depth index {center} is outside the waveform set's "
            f"{volume.n_levels} levels (valid 0..{volume.n_levels - 1})."
        )
    return center


def _receiver_gather(
    volume: MstcWaveformSet,
    config: MstcConfig,
    center: int,
) -> MstcGather:
    """R-mode: one firing, a contiguous physical receiver sub-array."""
    start0 = config.start_rx_index - 1
    stop0 = start0 + config.nrsa
    mid0 = start0 + config.k_mid
    matrix = np.array(
        volume.data[center, start0:stop0], copy=True, order="C"
    )
    spacing = np.asarray(volume.spacing_m[start0:stop0], dtype=float)
    return MstcGather(
        matrix=matrix,
        z_out_m=float(volume.depths_m[center] + volume.spacing_m[mid0]),
        mode=config.mode,
        nrsa=config.nrsa,
        start_rx_index=config.start_rx_index,
        receiver_indices=tuple(
            range(config.start_rx_index, config.start_rx_index + config.nrsa)
        ),
        firing_depths_m=np.full(config.nrsa, volume.depths_m[center], dtype=float),
        relative_offsets_m=np.abs(spacing - spacing[0]),
    )


def _transmitter_gather(
    volume: MstcWaveformSet,
    config: MstcConfig,
    center: int,
) -> MstcGather:
    """T-mode: the receiver-trajectory diagonal across NRSA firings."""
    k_mid = config.k_mid
    lo = center - k_mid
    hi = center + k_mid
    if lo < 0 or hi >= volume.n_levels:
        first = k_mid
        last = volume.n_levels - 1 - k_mid
        valid = f"{first}..{last}" if last >= first else "none"
        raise MstcBoundaryError(
            f"Transmitter mode needs {config.nrsa} consecutive firing depths "
            f"(levels {lo}..{hi}) around depth index {center} "
            f"({float(volume.depths_m[center]):.3f} m), but the set has "
            f"levels 0..{volume.n_levels - 1}. Valid output depths are {valid}; "
            "the gather never pads or repeats shots."
        )

    start0 = config.start_rx_index - 1
    rows = [
        volume.data[lo + row, start0 + row]
        for row in range(config.nrsa)
    ]
    matrix = np.array(rows, copy=True, order="C")
    firing_depths = np.asarray(volume.depths_m[lo:hi + 1], dtype=float)
    return MstcGather(
        matrix=matrix,
        z_out_m=float(0.5 * (firing_depths[0] + firing_depths[-1])),
        mode=config.mode,
        nrsa=config.nrsa,
        start_rx_index=config.start_rx_index,
        receiver_indices=tuple(
            range(config.start_rx_index, config.start_rx_index + config.nrsa)
        ),
        firing_depths_m=firing_depths,
        relative_offsets_m=np.abs(firing_depths - firing_depths[0]),
    )


def _stack_receiver_start(
    config: MstcConfig,
    position: int,
) -> int:
    """Receiver window for one tool position in the square MSTC block.

    The centre tool position uses ``start_rx_index``. Moving one tool station
    deeper shifts the physical receiver sub-array one receiver shallower. For
    the Figure 54 seven-position example this yields exactly ``R7–R13``,
    ``R6–R12``, …, ``R1–R7``. Wide apertures reach the physical end of a
    13-receiver tool; at that point the nearest valid sub-array is retained,
    while the source/tool position remains distinct.
    """
    raw_start = config.start_rx_index + config.k_mid - int(position)
    return max(1, min(config.max_start_rx_index, raw_start))


def gather_mstc_stack(
    waveforms: MstcWaveformSet | np.ndarray,
    mode: MstcMode | str,
    nrsa: NrsaChoice,
    start_rx_index: int = DEFAULT_START_RX_INDEX,
    *,
    depth_index: int | None = None,
) -> MstcStack:
    """Build the complete ``NRSA × NRSA`` Figure 54/55 acquisition block.

    The selected output level is the central tool position. Consecutive tool
    positions are read above and below it; each provides a moving contiguous
    receiver sub-array. Receiver mode reports the central sub-array midpoint.
    Transmitter mode reports the midpoint between the first and last firing
    positions. Neither mode pads missing tool positions at the log boundary.
    """
    volume = _coerce_waveform_set(waveforms)
    config = MstcConfig(
        mode=mode,
        nrsa=nrsa,
        start_rx_index=start_rx_index,
        n_receivers=volume.n_receivers,
    )
    center = _resolve_center_index(volume, config, depth_index)
    lo = center - config.k_mid
    hi = center + config.k_mid
    if lo < 0 or hi >= volume.n_levels:
        raise MstcBoundaryError(
            f"{config.mode.short}-mode needs {config.nrsa} consecutive tool positions "
            f"(levels {lo}..{hi}) around depth index {center}; the set has levels "
            f"0..{volume.n_levels - 1}. The MSTC stack never pads or repeats positions."
        )

    gathers: list[MstcGather] = []
    for position, firing_index in enumerate(range(lo, hi + 1)):
        start = _stack_receiver_start(config, position)
        # Every tool position contributes one physical receiver sub-array.
        # Its processing axis is receiver separation in both modes; the T-mode
        # output reference itself is the transmitter-position midpoint below.
        gather = _receiver_gather(
            volume,
            MstcConfig(
                mode=config.mode,
                nrsa=config.nrsa,
                start_rx_index=start,
                n_receivers=config.n_receivers,
            ),
            firing_index,
        )
        gathers.append(gather)

    if config.mode is MstcMode.RECEIVER:
        z_out = gathers[config.k_mid].z_out_m
    else:
        z_out = float(0.5 * (gathers[0].firing_depths_m[0] + gathers[-1].firing_depths_m[0]))
    return MstcStack(
        gathers=tuple(gathers),
        z_out_m=z_out,
        mode=config.mode,
        nrsa=config.nrsa,
        center_depth_index=center,
    )


def gather_mstc_matrix(
    waveforms: MstcWaveformSet | np.ndarray,
    mode: MstcMode | str,
    nrsa: NrsaChoice,
    start_rx_index: int = DEFAULT_START_RX_INDEX,
    *,
    depth_index: int | None = None,
) -> MstcGather:
    """Gather the ``(NRSA, n_samples)`` waveform matrix for one output depth.

    Parameters
    ----------
    waveforms:
        A :class:`MstcWaveformSet` (preferred), a raw
        ``(levels, receivers, samples)`` array, or a single
        ``(receivers, samples)`` firing for R-mode.
    mode:
        ``"R-Mode"`` or ``"T-Mode"`` (aliases ``R``/``T`` accepted).
    nrsa:
        3, 5, 7, 9, 11, or ``"Full"``. ``"Full"`` is the whole 13-receiver
        array on a SonicScanner.
    start_rx_index:
        1-based first receiver of the selected sub-array. Valid range is
        ``1 .. n_receivers - NRSA + 1``.
    depth_index:
        Output level. Required for a multi-level set unless the set was
        constructed with ``center_index`` (or is exactly one T-mode window).
        R-mode reads the firing at this level; T-mode centres the firing
        window on it.

    Returns
    -------
    MstcGather
        ``matrix`` is ``(NRSA, n_samples)`` and ``z_out_m`` is the output
        reference depth. The object also unpacks as ``matrix, z_out_m``.

    Raises
    ------
    MstcConfigError
        Invalid mode/NRSA/start receiver combination.
    MstcInputError
        Incompatible waveform shape or an unresolved output depth.
    MstcBoundaryError
        T-mode lacks ``k_mid`` firing levels on both sides of the output
        depth, or the output depth is outside the log. No zero padding or
        edge-shot repetition is performed.
    """
    volume = _coerce_waveform_set(waveforms)
    config = MstcConfig(
        mode=mode,
        nrsa=nrsa,
        start_rx_index=start_rx_index,
        n_receivers=volume.n_receivers,
    )
    center = _resolve_center_index(volume, config, depth_index)
    if config.mode is MstcMode.RECEIVER:
        return _receiver_gather(volume, config, center)
    return _transmitter_gather(volume, config, center)


__all__ = [
    "DEFAULT_NRSA",
    "DEFAULT_START_RX_INDEX",
    "MstcBoundaryError",
    "MstcConfig",
    "MstcConfigError",
    "MstcError",
    "MstcGather",
    "MstcStack",
    "MstcInputError",
    "MstcMode",
    "MstcWaveformSet",
    "NRSA_CHOICES",
    "NRSA_COUNTS",
    "NRSA_FULL",
    "NrsaChoice",
    "SONICSCANNER_N_RECEIVERS",
    "SONICSCANNER_PITCH_M",
    "SONICSCANNER_REFERENCE_INDEX",
    "SONICSCANNER_REFERENCE_RECEIVER",
    "default_spacing_m",
    "gather_mstc_matrix",
    "gather_mstc_stack",
    "parse_nrsa",
]
