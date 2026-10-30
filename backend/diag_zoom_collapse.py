"""Zoom into the level-11 collapses found by diag_real_band_widths.py.

For the two anomalous depths (3209 m T-mode, 3662 m R-mode) print the
in-band slowness profile (peak coherence per slowness) around the ridge, plus
per-shot map widths before the stack, so a split/dominant-ridge cause is
visible.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

import duckdb
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

DB = Path("/Users/evaristo_ariza/test/ProjectsFolder/Test/project.duckdb")


def profile(coh: np.ndarray, slowness: np.ndarray) -> None:
    col_peak = coh.max(axis=1)
    peak_t = coh.argmax(axis=1)
    order = np.argsort(col_peak)[::-1][:14]
    for si in sorted(order):
        t = 540 + int(peak_t[si]) * 108
        print(f"    s={slowness[si]:6.1f}  peak={col_peak[si]:.3f}  t={t}µs")


def main() -> None:
    tmp = Path("/tmp/diag_waveforms.duckdb")
    if tmp.exists():
        tmp.unlink()
    shutil.copy(DB, tmp)
    for suffix in (".wal",):
        source = Path(str(DB) + suffix)
        if source.exists():
            shutil.copy(source, Path(str(tmp) + suffix))
    conn = duckdb.connect(str(tmp), read_only=True)
    from services.waveform_lab import waveform_cache_from_dataset

    cards = conn.execute(
        "SELECT channel_name, dataset_id FROM waveform_channels"
        " WHERE is_active = TRUE AND channel_name = 'WFA3_MONO'"
    ).fetchall()
    if not cards:
        raise SystemExit("missing WFA3_MONO")
    cache = waveform_cache_from_dataset(conn, cards[0][1], channel_name="WFA3_MONO")

    from petrophysics.acoustic import (
        STCEngine,
        STCParams,
        receiver_map,
        sheared_start,
        shot_indices,
        transmitter_synthetic_stack,
    )

    engine = STCEngine(cache.geometry(), STCParams(nrsa=11, nshots=11))
    depths = np.asarray(cache.depth_m)
    slowness = np.asarray(engine.slowness, dtype=float)

    for di, mode in ((2974, "T"), (5947, "R")):
        print(f"\n### depth idx {di} ({depths[di]:.2f} m) — {mode} mode, nrsa=11")
        frame = engine.filter_gather(np.asarray(cache.waveforms[di]))
        r_map = receiver_map(engine, frame)
        if mode == "R":
            print("  R in-band slowness profile (top peaks):")
            profile(r_map, slowness)
        windows = shot_indices(di, cache.n_levels, 11)
        print(f"  window={windows}")
        anchors = {}
        maps = {}
        n_rx = engine.geometry.n_receivers
        for j in windows:
            f = engine.filter_gather(np.asarray(cache.waveforms[j]))
            anchors[j] = engine.anchor(f)
            if mode == "T":
                start = sheared_start(n_rx, 11, j - di)
                maps[(j, start)] = engine.stc_map(
                    f, start, 11, engine.relative_offsets(start, 11)
                )
        if mode == "T":
            stack = transmitter_synthetic_stack(engine, maps, anchors, di, cache.n_levels)
            if stack is None:
                print("  synthetic stack: None")
            else:
                print("  synthetic stack in-band profile:")
                profile(stack, slowness)
            # per-shot widths
            for j in windows:
                m = maps.get((j, sheared_start(n_rx, 11, j - di)))
                if m is None:
                    print(f"    shot {j}: missing")
                    continue
                col = m.max(axis=1)
                above = np.where(col >= 0.6)[0]
                width = float(slowness[above[-1]] - slowness[above[0]]) if above.size else 0.0
                print(
                    f"    shot {j}: anchor={anchors[j]:.0f} peak={col.max():.3f}"
                    f" w0.6={width:.0f}"
                )
    conn.close()


if __name__ == "__main__":
    main()
