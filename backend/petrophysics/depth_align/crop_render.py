"""Interval crop rendering for vision-assisted depth alignment.

Renders depth intervals of the reference and target curves side-by-side
(depth axis vertical, left/right panels like the alignment UI) to PNG bytes.
Pure computation: no FastAPI, no database, no project IO.

Scale is the classic wireline "1:100" reading: one figure inch of depth
covers ``SCALE_SPAN_PER_INCH`` depth units. ``render_interval_png`` sizes the
figure from that span, so a 10-unit chunk renders identically no matter which
depths it covers; ``chunk_bands`` enumerates reference-depth windows so a
long interval can be served chunk-by-chunk (one image + one model call each).
Bands are never wider than ``chunk_units``: when a range needs more bands
than the call cap, the band list is *sampled* (anchor bands first) instead of
widening the images past the reading scale.

The image is a *second opinion* input for the local vision model; the
numeric series and the deterministic guards in the assist service remain
authoritative.
"""
from __future__ import annotations

import io
from typing import Sequence

import numpy as np

# 1:100 at 1000 ft = 10 inches. One inch covers 10 depth units
# (feet when the project is in ft, metres when in m — the chunk width and the
# scale both follow the project's unit system, hardcoded nowhere).
SCALE_SPAN_PER_INCH = 10.0

MAX_FIGURE_HEIGHT_IN = 11.0  # keep single-chunk images bounded


def _require_matplotlib():
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt

        return plt
    except Exception as exc:  # pragma: no cover - environment without matplotlib
        raise RuntimeError(
            "matplotlib is required for the visual assist pass but is not installed."
        ) from exc


def _figure_png(fig) -> bytes:
    buffer = io.BytesIO()
    # 80 dpi keeps the figure readable while roughly halving the image tokens
    # the vision model spends: the server log showed ~5.4k prompt tokens per
    # call at 110 dpi, which left no room for completion inside an 8k window.
    fig.savefig(buffer, format="png", dpi=80, bbox_inches="tight")
    import matplotlib.pyplot as plt

    plt.close(fig)
    return buffer.getvalue()


def _covered_range(
    ref_depths: Sequence[float],
    visible_from: float | None,
    visible_to: float | None,
) -> tuple[float, float]:
    depths = np.asarray(ref_depths, dtype=float)
    finite = depths[np.isfinite(depths)]
    if finite.size == 0:
        raise ValueError("No finite reference depths to chunk.")
    lo = float(np.min(finite))
    hi = float(np.max(finite))
    if visible_from is not None and visible_to is not None and visible_to > visible_from:
        lo, hi = max(lo, float(visible_from)), min(hi, float(visible_to))
        if not hi > lo:
            raise ValueError("The visible band contains no reference data.")
    return lo, hi


def _tile(lo: float, hi: float, width: float) -> list[tuple[float, float]]:
    bands: list[tuple[float, float]] = []
    start = lo
    while start < hi - 1e-9:
        end = min(start + width, hi)
        bands.append((round(start, 3), round(end, 3)))
        start = end
    return bands


def band_count(
    ref_depths: Sequence[float],
    *,
    chunk_units: float = 25.0,
    visible_from: float | None = None,
    visible_to: float | None = None,
) -> int:
    """Number of ``chunk_units``-wide bands needed to tile the covered range."""
    width = float(chunk_units)
    if width <= 0:
        raise ValueError("chunk_units must be positive.")
    lo, hi = _covered_range(ref_depths, visible_from, visible_to)
    return len(_tile(lo, hi, width))


def chunk_bands(
    ref_depths: Sequence[float],
    *,
    chunk_units: float = 25.0,
    visible_from: float | None = None,
    visible_to: float | None = None,
    max_chunks: int = 24,
    priority_depths: Sequence[float] | None = None,
) -> list[tuple[float, float]]:
    """Reference-depth windows covering the data (or the viewport) for vision calls.

    Bands tile the covered range with no overlap and are never wider than
    ``chunk_units``, so one rendered image always keeps the 1:100 reading
    scale and the prompt stays inside a bounded context window.

    When the range needs more than ``max_chunks`` bands, the list is sampled
    instead of widened: bands containing a ``priority_depths`` value (existing
    anchors) come first, then evenly strided bands fill the remaining slots.
    The vision path is one model call per band, so this is the only way to
    serve a wide "show me this screen" request without an unbounded sequence
    of calls or unreadably tall images.
    """
    width = float(chunk_units)
    if width <= 0:
        raise ValueError("chunk_units must be positive.")
    if max_chunks < 1:
        raise ValueError("max_chunks must be at least 1.")
    lo, hi = _covered_range(ref_depths, visible_from, visible_to)
    tiles = _tile(lo, hi, width)
    if len(tiles) <= max_chunks:
        return tiles

    prio_idx: list[int] = []
    for depth in sorted({float(d) for d in (priority_depths or [])}):
        if not (lo <= depth <= hi):
            continue
        idx = min(len(tiles) - 1, max(0, int((depth - lo) / width)))
        if idx not in prio_idx:
            prio_idx.append(idx)
    if len(prio_idx) > max_chunks:
        # More anchor bands than slots: stride them so the kept anchors
        # stay spread across the range instead of clustering at the top.
        step = len(prio_idx) / max_chunks
        prio_idx = [prio_idx[min(int(k * step), len(prio_idx) - 1)] for k in range(max_chunks)]
    keep: set[int] = set(prio_idx)

    remaining = [i for i in range(len(tiles)) if i not in keep]
    slots = max_chunks - len(keep)
    if slots > 0 and remaining:
        step = len(remaining) / slots
        for k in range(slots):
            keep.add(remaining[min(int(k * step), len(remaining) - 1)])
    return [tiles[i] for i in sorted(keep)]


def render_interval_png(
    ref_depths: Sequence[float],
    ref_values: Sequence[float],
    tgt_depths: Sequence[float],
    tgt_values: Sequence[float],
    *,
    ref_from: float,
    ref_to: float,
    anchors: Sequence[dict] | None = None,
) -> bytes:
    """Render ref/tgt panels for the reference-depth window ``[ref_from, ref_to]``.

    Figure height follows the 1:100 scale: ``SCALE_SPAN_PER_INCH`` depth units
    per figure inch (capped at ``MAX_FIGURE_HEIGHT_IN``), so every chunk reads
    at the same visual scale.
    """
    plt = _require_matplotlib()

    ref_d = np.asarray(ref_depths, dtype=float)
    ref_v = np.asarray(ref_values, dtype=float)
    tgt_d = np.asarray(tgt_depths, dtype=float)
    tgt_v = np.asarray(tgt_values, dtype=float)

    in_window = (ref_d >= ref_from) & (ref_d <= ref_to)
    n = int(in_window.sum())
    if n < 2:
        raise ValueError("The chosen interval contains fewer than two reference samples.")

    ref_idx = np.flatnonzero(in_window)
    ref_x, ref_y = ref_d[ref_idx], ref_v[ref_idx]

    anchor_pairs = []
    for a in anchors or []:
        try:
            rd = float(a.get("refDepth", a.get("ref_depth")))
            td = float(a.get("tgtDepth", a.get("tgt_depth")))
        except (KeyError, TypeError, ValueError):
            continue
        if np.isfinite(rd) and np.isfinite(td):
            anchor_pairs.append((rd, td))

    shift = float(np.median(np.asarray([p[1] - p[0] for p in anchor_pairs]))) if anchor_pairs else 0.0
    t_from, t_to = ref_from + shift, ref_to + shift
    t_in = (tgt_d >= t_from) & (tgt_d <= t_to)
    tgt_idx = np.flatnonzero(t_in)
    tgt_x, tgt_y = tgt_d[tgt_idx], tgt_v[tgt_idx]

    span = float(ref_to - ref_from)
    height_in = min(MAX_FIGURE_HEIGHT_IN, max(2.0, span / SCALE_SPAN_PER_INCH))

    fig, (ax_ref, ax_tgt) = plt.subplots(
        1, 2, figsize=(5.2, height_in), sharey=False, gridspec_kw={"wspace": 0.35}
    )
    ax_ref.plot(ref_y, ref_x, color="#3B82F6", lw=0.9)
    ax_ref.set_title(f"REFERENCE {ref_from:.0f}\u2013{ref_to:.0f}", fontsize=9, loc="left")
    ax_ref.invert_yaxis()
    ax_ref.tick_params(labelsize=7)

    ax_tgt.plot(tgt_y, tgt_x, color="#F59E0B", lw=0.9)
    ax_tgt.set_title("TARGET (raw depths)", fontsize=9, loc="left")
    ax_tgt.tick_params(labelsize=7)

    for rd, td in anchor_pairs:
        if ref_from <= rd <= ref_to:
            ax_ref.axhline(rd, color="#8B5CF6", lw=0.7, ls=":", alpha=0.65)
            # The target panel shares the depth axis (its own depth numbering,
            # shifted by the median anchor), so anchor marks run horizontally:
            # axvline on this vertical-axis panel draws marks in the wrong place
            # and confuses the vision model.
            ax_tgt.axhline(td, color="#8B5CF6", lw=0.7, ls=":", alpha=0.65)

    ax_ref.set_ylabel("depth", fontsize=8)
    return _figure_png(fig)
