"""Deterministic rendering of depth-alignment windows for the VLM.

Uses matplotlib with the Agg backend.  Output is byte-identical for identical
inputs (fixed canvas, fonts, colours, DPI) so crops can be cached and used in
golden-image tests.
"""

from __future__ import annotations

import hashlib
import io
from typing import Optional, Sequence

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np

from .config import ReviewConfig
from .types import Window

# Fixed style for determinism.
_STYLE = {
    "figure.figsize": (6.0, 6.0),
    "figure.dpi": 128.0,
    "font.family": "DejaVu Sans",
    "font.size": 9,
    "axes.edgecolor": "#333333",
    "axes.linewidth": 0.8,
    "savefig.dpi": 128.0,
    "savefig.bbox": "tight",
    "savefig.pad_inches": 0.05,
}

for _k, _v in _STYLE.items():
    matplotlib.rcParams[_k] = _v

_CACHE: dict = {}


def _cache_key(ref_depths, ref_values, tgt_values_warped, anchors, window, cfg, ghosts) -> str:
    h = hashlib.sha256()
    h.update(np.asarray(ref_depths).tobytes())
    h.update(np.asarray(ref_values).tobytes())
    h.update(np.asarray(tgt_values_warped).tobytes())
    h.update(repr(window.top).encode())
    h.update(repr(window.bottom).encode())
    h.update(repr(sorted(anchors)).encode() if anchors else b"")
    h.update(repr(ghosts).encode() if ghosts else b"")
    h.update(repr(cfg.window_size).encode())
    return h.hexdigest()


def _norm(series):
    s = np.asarray(series, dtype=float)
    m = np.isfinite(s)
    if not m.any():
        return s
    mu = np.nanmean(s[m])
    sd = np.nanstd(s[m])
    if sd == 0 or not np.isfinite(sd):
        sd = 1.0
    out = (s - mu) / sd
    out[~m] = np.nan
    return out


def render_window(
    ref_depths: Sequence[float],
    ref_values: Sequence[float],
    tgt_values_warped: Sequence[float],
    anchors: Sequence,
    window: Window,
    cfg: ReviewConfig,
    ghosts: Optional[Sequence] = None,
) -> bytes:
    """Render one window to PNG bytes. Deterministic and cached."""
    ref_depths = np.asarray(ref_depths, dtype=float)
    ref_values = np.asarray(ref_values, dtype=float)
    tgt = np.asarray(tgt_values_warped, dtype=float)

    inw = (ref_depths >= window.top) & (ref_depths <= window.bottom)
    rd = ref_depths[inw]
    rv = _norm(ref_values[inw])
    tv = _norm(tgt[inw])

    key = _cache_key(rd, rv, tv, anchors, window, cfg, ghosts)
    if key in _CACHE:
        return _CACHE[key]

    fig, ax = plt.subplots()
    ax.plot(rv, rd, color="#1f77b4", linewidth=1.2, label="reference")
    ax.plot(tv, rd, color="#d62728", linewidth=1.2, linestyle="--", label="target (warped)")
    ax.invert_yaxis()
    ax.set_xlabel("normalised value")
    ax.set_ylabel("depth (ref)")
    ax.set_title(f"window {window.top:.1f}-{window.bottom:.1f}")
    ax.grid(True, alpha=0.3)

    # anchors
    for a in anchors or []:
        if isinstance(a, dict):
            rd_ = a.get("depth_ref", a.get("refDepth", a.get("ref_depth")))
            aid = a.get("id", "")
        else:
            rd_ = getattr(a, "depth_ref", getattr(a, "refDepth", None))
            aid = getattr(a, "id", "")
        if rd_ is None:
            continue
        if window.top <= float(rd_) <= window.bottom:
            ax.axhline(float(rd_), color="#7c3aed", linewidth=0.8, linestyle=":")
            ax.text(rv[-1] if rv.size else 0, float(rd_), f" {aid}", color="#7c3aed",
                    fontsize=8, va="center")

    # ghosts
    for g in ghosts or []:
        if isinstance(g, dict):
            gd = g.get("depth_ref", g.get("refDepth", g.get("ref_depth")))
            gid = g.get("id", "ghost")
        else:
            gd = getattr(g, "depth_ref", getattr(g, "refDepth", None))
            gid = getattr(g, "id", "ghost")
        if gd is None:
            continue
        if window.top <= float(gd) <= window.bottom:
            ax.axhline(float(gd), color="#10b981", linewidth=0.8, linestyle="--", alpha=0.6)
            ax.text(rv[-1] if rv.size else 0, float(gd), f" {gid}", color="#10b981",
                    fontsize=8, va="center", alpha=0.6)

    ax.legend(loc="lower right", fontsize=8)
    buf = io.BytesIO()
    fig.savefig(buf, format="png")
    plt.close(fig)
    data = buf.getvalue()
    _CACHE[key] = data
    return data
