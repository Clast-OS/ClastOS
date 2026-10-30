"""Ad-hoc diagnostic: coherence-ridge width across stack levels (nrsa/nshots).

Builds the synthetic fixture cache, computes R and T coherence maps at several
depths for each shared level choice, and prints the in-band ridge width (the
slowness extent of coherence above 0.6/0.75/0.9 at the ridge centre time) plus
the T-mode gate counts, so ordering anomalies are visible numerically.
"""
from __future__ import annotations

import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

from petrophysics.acoustic import (
    AcousticGeometry,
    STCEngine,
    STCParams,
    receiver_map,
    sheared_start,
    transmitter_synthetic_stack,
    usable_shots,
    shot_indices,
)
from services.acoustic_store import load_cache
from tests.acoustic_fixtures import build_cache


def ridge_width(coh: np.ndarray, slowness: np.ndarray, level: float) -> tuple[float, float, float]:
    """(width_us_ft, centre_slowness, peak) of the coherence ridge >= level.

    Width is measured on the time column with the highest in-band coherence.
    """
    profile = coh[:, True].max(axis=1) if coh.ndim == 3 else None
    # Collapse over the in-band time columns: peak coherence per slowness.
    col_peak = coh.max(axis=1)
    best_ti = int(np.argmax(coh.max(axis=0)))
    above = np.where(col_peak >= level)[0]
    if above.size == 0:
        return (0.0, float(slowness[int(np.argmax(col_peak))]), float(col_peak.max()))
    width = float(slowness[above[-1]] - slowness[above[0]])
    centre = float(slowness[int(np.argmax(col_peak))])
    return (width, centre, float(col_peak.max()))


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        cache = load_cache(build_cache(tmp, with_vendor=False))
        depth_count = cache.n_levels
        choose = [int(np.argmin(np.abs(np.asarray(cache.depth_m) - d)))
                  for d in np.linspace(cache.depth_m[1], cache.depth_m[-2], 5)]
        choose = sorted(set(choose))
        # Real-data-like time grid from the lab defaults (540..5184 step 108).
        for nrsa in (3, 5, 7, 9, 11, 13):
            params = STCParams(nrsa=nrsa, nshots=nrsa)
            engine = STCEngine(cache.geometry(), params)
            print(f"\n=== level {nrsa} (nrsa={nrsa}, nshots={nrsa}) ===")
            for di in choose:
                frames = {}
                anchors = {}
                for j in shot_indices(di, cache.n_levels, nrsa):
                    frames[j] = engine.filter_gather(np.asarray(cache.waveforms[j]))
                    anchors[j] = engine.anchor(frames[j])

                # R: overlapping subarray average of the centred frame.
                r_map = receiver_map(engine, frames[di])

                # T: FIG-55 sheared map stack.
                maps = {}
                n_rx = cache.n_receivers
                for j in shot_indices(di, cache.n_levels, nrsa):
                    start = sheared_start(n_rx, nrsa, j - di)
                    maps[(j, start)] = engine.stc_map(
                        frames[j], start, nrsa, engine.relative_offsets(start, nrsa)
                    )
                synthetic = transmitter_synthetic_stack(engine, maps, anchors, di, cache.n_levels)
                if synthetic is None:
                    start, rel = engine.centered_subarray()
                    synthetic = engine.stc_map(frames[di], start, nrsa, rel)
                kept, detail = usable_shots(engine, anchors, di, cache.n_levels)
                r_line = "  ".join(
                    f"w{level}={ridge_width(r_map, engine.slowness, level)[0]:6.1f}"
                    for level in (0.6, 0.75, 0.9)
                )
                t_line = "  ".join(
                    f"w{level}={ridge_width(synthetic, engine.slowness, level)[0]:6.1f}"
                    for level in (0.6, 0.75, 0.9)
                )
                print(
                    f"  depth idx {di:3d} ({float(cache.depth_m[di]):7.1f} m)"
                    f" | R peak={ridge_width(r_map, engine.slowness, 0.6)[2]:.2f} {r_line}"
                    f" | T peak={ridge_width(synthetic, engine.slowness, 0.6)[2]:.2f} {t_line}"
                    f" | T kept={len(kept)}/{len(detail['window'])}"
                )


if __name__ == "__main__":
    main()
