"""STC kernel: FIR band-pass, trace filter, shift-plan cache, coherence map.

This is a faithful port of ``build_main_stc_RT_fast.py:129-242``. Every
floating-point operation is issued in the same order as the original loop
kernel (``stc_sub_ref`` in ``_bench_stc4.py``), because the validated claim for
that code is bit-identity, not approximation.

The one structural change is that module-level globals became instance state on
:class:`STCEngine`. The arithmetic is untouched.
"""
from __future__ import annotations

from collections import OrderedDict

import numpy as np

from .params import AcousticGeometry, STCParams

# A lab session that drags parameter sliders can mint a new plan per grid, so
# the cache is bounded. Eviction never changes a result, only the cost of the
# next call with the same geometry.
_MAX_PLANS = 32


class _Plan:
    """Precomputed gather geometry for one (subarray size, offsets) pair."""

    __slots__ = ("W0c", "W1c", "VALF", "IDX0", "IDX1", "FZERO", "pad")

    def __init__(self) -> None:
        self.W0c: list[np.ndarray] = []
        self.W1c: list[np.ndarray] = []
        self.VALF: list[np.ndarray] = []
        self.IDX0: list[np.ndarray] = []
        self.IDX1: list[np.ndarray] = []
        self.FZERO: list[bool] = []
        self.pad: int = 0


def fir(lo: float, hi: float, taps: int, fs: float) -> np.ndarray:
    """Windowed-sinc band-pass FIR with a Hamming taper.

    Verbatim from ``build_main_stc_RT_fast.py:129-141``. An even ``taps`` count
    is rounded up so the filter stays linear-phase.
    """
    if taps % 2 == 0:
        taps += 1
    n = np.arange(taps)
    k = n - (taps - 1) // 2

    def sn2(x: np.ndarray) -> np.ndarray:
        return np.where(np.abs(x) < 1e-12, 1.0, np.sin(np.pi * x) / (np.pi * x))

    fl, fh = lo / fs, hi / fs
    with np.errstate(divide="ignore", invalid="ignore"):
        h = 2 * fh * sn2(2 * fh * k) - (2 * fl * sn2(2 * fl * k) if fl > 0 else 0)
    return h * (0.54 - 0.46 * np.cos(2 * np.pi * n / (taps - 1)))


def filt(gather: np.ndarray, hfir: np.ndarray) -> np.ndarray:
    """Band-pass every trace, then remove each trace's own mean.

    Verbatim from ``build_main_stc_RT_fast.py:147-149``.
    """
    out = np.stack([np.convolve(row, hfir, mode="same") for row in gather])
    return out - out.mean(axis=1, keepdims=True)


def anchor_r7(gather: np.ndarray, ref_receiver: int, dt_us: float) -> float:
    """First-break anchor time (us) on the reference receiver.

    Used only to align transmitter-mode shots. Verbatim from
    ``build_main_stc_RT_fast.py:152-158``.
    """
    segment = np.abs(gather[ref_receiver][40:])
    peak = segment.max()
    if peak < 1e-9:
        return float("nan")
    hit = np.where(segment > 0.25 * peak)[0]
    return float((hit[0] + 40) * dt_us) if len(hit) else float("nan")


def reduce_map(coh: np.ndarray, inband: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Collapse a coherence map to the two per-depth products the pipeline keeps.

    ``profile`` is ``coh[:, inband].max(axis=1)`` — the slowness projection the
    original stores. ``tau_index`` is ``coh.argmax(axis=1)`` — the raw intercept
    index that ``_tau()`` reads (note: over the *full* time axis, matching the
    original, not just the in-band window).

    Keeping these two arrays instead of the full ``(n_slowness, n_time)`` cube
    drops steady-state memory by ~88x with no numeric change.
    """
    profile = coh[:, inband].max(axis=1)
    return profile, coh.argmax(axis=1).astype(np.int16)


class STCEngine:
    """Slowness-time-coherence estimator bound to one geometry and parameter set.

    One instance per worker process (or per request). The plan cache is
    instance state, so concurrent requests cannot corrupt each other.
    """

    def __init__(self, geometry: AcousticGeometry, params: STCParams) -> None:
        geometry.validate()
        params.validate(geometry)
        self.geometry = geometry
        self.params = params
        self.seg = int(geometry.n_samples)
        self.slowness = params.slowness
        self.times = params.times
        self.inband = params.inband()
        self.win = params.win_samples_for(geometry)
        self.i0, self.i1, self.window_ok = params.window_indices(geometry)
        self.hfir = fir(params.f_lo, params.f_hi, params.filt_len, geometry.sample_rate_hz)
        self._plans: OrderedDict[tuple, _Plan] = OrderedDict()

    # -- geometry helpers ------------------------------------------------
    @property
    def n_slowness(self) -> int:
        return int(self.slowness.size)

    @property
    def n_times(self) -> int:
        return int(self.times.size)

    def relative_offsets(self, start: int, count: int) -> np.ndarray:
        """Offsets for a subarray, measured from that subarray's first receiver."""
        z = self.geometry.rel_rx
        return z[start:start + count] - z[start]

    def centered_subarray(self) -> tuple[int, np.ndarray]:
        """(first receiver, offsets) for the transmitter-mode subarray."""
        count = int(self.params.nrsa)
        start = (self.geometry.n_receivers - count) // 2
        return start, self.relative_offsets(start, count)

    # -- shift plan ------------------------------------------------------
    def plan(self, rel: np.ndarray, m0: int) -> _Plan:
        """Build (or reuse) the fractional-shift gather plan.

        ``rel`` must be an integer-count array of subarray-relative offsets.
        The key is value-based, so two depths with the same geometry share one
        plan — the property that makes the cache safe.
        """
        key = (int(m0), np.asarray(rel).tobytes())
        cached = self._plans.get(key)
        if cached is not None:
            self._plans.move_to_end(key)
            return cached

        p = _Plan()
        sl = self.slowness
        seg = self.seg
        samp = np.arange(seg, dtype=np.int32)

        # h = s * rel[a] / dt, exactly as the original loop kernel computes it.
        h = np.outer(sl, np.asarray(rel)[:m0]) / self.geometry.dt_us
        floor_h = np.floor(h)
        i0 = floor_h.astype(np.int32)
        frac = h - floor_h
        row_ok = (i0 >= 0) & (i0 < seg - 1)

        w0 = np.where(row_ok, 1.0 - frac, 0.0)
        w1 = np.where(row_ok, frac, 0.0)

        # Validity threshold replicating the reference shift_trace per (s, a):
        #   f == 0: o[:seg-i0]   = r[i0:]            -> valid k <= seg-1-i0
        #   f  > 0: o[:seg-i0-1] = r[i0:]*(1-f)+...  -> valid k <= seg-2-i0
        #   i0 < 0 or i0 >= seg-1: all-zero output
        thresh = np.where(frac == 0.0, seg - 1 - i0, seg - 2 - i0)
        thresh = np.where(row_ok, thresh, -1)
        valid = samp[None, None, :] <= thresh[:, :, None]

        p.W0c = [np.ascontiguousarray(w0[:, a])[:, None] for a in range(m0)]
        p.W1c = [np.ascontiguousarray(w1[:, a])[:, None] for a in range(m0)]
        p.VALF = [np.ascontiguousarray(valid[:, a].astype(np.float64)) for a in range(m0)]
        idx0 = [(i0[:, a][:, None] + samp[None, :]) for a in range(m0)]
        p.pad = int(i0.max()) + 2
        # int16 keeps the gather cache small (~54 MB/worker in the original).
        # Fall back to int32 for pathological grids instead of overflowing.
        widest = max((int(v.max()) if v.size else 0) for v in idx0) if idx0 else 0
        dtype = np.int16 if widest < 32000 else np.int32
        p.IDX0 = [np.ascontiguousarray(v.astype(dtype)) for v in idx0]
        p.IDX1 = [np.ascontiguousarray((v + 1).astype(dtype)) for v in p.IDX0]
        p.FZERO = [not frac[:, a].any() for a in range(m0)]

        self._plans[key] = p
        if len(self._plans) > _MAX_PLANS:
            self._plans.popitem(last=False)
        return p

    # -- the kernel ------------------------------------------------------
    def stc_map(
        self,
        gather: np.ndarray,
        start: int,
        m0: int,
        rel: np.ndarray,
    ) -> np.ndarray:
        """Coherence map ``(n_slowness, n_time)`` for one subarray.

        Verbatim port of ``stc_fast``. The accumulation order over receivers is
        the whole point: ``np.multiply(..., out=)`` / ``np.add(..., out=)``
        followed by in-place ``st += x`` reproduces the reference's sequential
        ``gg.sum(axis=0)`` exactly.
        """
        out = np.zeros((self.n_slowness, self.n_times))
        plan = self.plan(rel, m0)
        ns, seg = self.n_slowness, self.seg

        st = np.zeros((ns, seg))
        ee = np.zeros((ns, seg))
        x = np.empty((ns, seg))
        rp = np.empty(seg + plan.pad)
        rp[seg:] = 0.0

        for a in range(m0):
            rp[:seg] = gather[start + a]
            v0 = rp[plan.IDX0[a]]
            np.multiply(v0, plan.W0c[a], out=v0)
            if plan.FZERO[a]:
                np.copyto(x, v0)
            else:
                v1 = rp[plan.IDX1[a]]
                np.multiply(v1, plan.W1c[a], out=v1)
                np.add(v0, v1, out=x)
            x *= plan.VALF[a]
            st += x
            x *= x
            ee += x

        es = np.zeros((ns, seg + 1))
        ea = np.zeros((ns, seg + 1))
        np.multiply(st, st, out=st)
        np.cumsum(st, axis=1, out=es[:, 1:])
        np.cumsum(ee, axis=1, out=ea[:, 1:])

        num = es[:, self.i1] - es[:, self.i0]
        den = ea[:, self.i1] - ea[:, self.i0]
        np.divide(num, m0 * den + 1e-12, out=out, where=self.window_ok[None, :])
        return np.clip(out, 0, 1)

    # -- convenience -----------------------------------------------------
    def filter_gather(self, raw: np.ndarray) -> np.ndarray:
        """Filter a raw int gather the way the pipeline does before STC."""
        return filt(np.asarray(raw).astype(np.float64)[:, : self.seg], self.hfir)

    def anchor(self, filtered_gather: np.ndarray) -> float:
        return anchor_r7(
            filtered_gather, self.geometry.ref_receiver, self.geometry.dt_us
        )
