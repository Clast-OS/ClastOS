"""Quantify T-mode (synthetic stack) ridge-width ordering on the real data.

Same measurement as diag_order_rate.py but for the transmitter-mode product
(anchor-aligned sheared map stack), which is what the lab's T panel plots.
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

import duckdb
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

DB = Path("/Users/evaristo_ariza/test/ProjectsFolder/Test/project.duckdb")


def width(coh: np.ndarray, slowness: np.ndarray, level: float) -> float:
    col_peak = coh.max(axis=1)
    above = np.where(col_peak >= level)[0]
    return float(slowness[above[-1]] - slowness[above[0]]) if above.size else 0.0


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
    cache = waveform_cache_from_dataset(conn, cards[0][1], channel_name="WFA3_MONO")

    from petrophysics.acoustic import (
        STCEngine,
        STCParams,
        sheared_start,
        shot_indices,
        transmitter_synthetic_stack,
    )

    levels = (3, 5, 7, 9, 11)
    engines = {lv: STCEngine(cache.geometry(), STCParams(nrsa=lv, nshots=lv)) for lv in levels}
    slowness = np.asarray(engines[3].slowness, dtype=float)
    depths = np.asarray(cache.depth_m)
    n_rx = cache.n_receivers

    sample = sorted(set(int(i) for i in np.linspace(200, cache.n_levels - 200, 40)))
    violations = {c: [] for c in (0.6, 0.75, 0.9)}
    kept_lo = 0
    for di in sample:
        widths_at = {}
        window_cache = {}
        for lv in levels:
            engine = engines[lv]
            window = shot_indices(di, cache.n_levels, lv)
            frames, anchors, maps = {}, {}, {}
            for j in window:
                if j not in window_cache:
                    window_cache[j] = engine.filter_gather(np.asarray(cache.waveforms[j]))
                frames[j] = window_cache[j]
                anchors[j] = engine.anchor(frames[j])
                start = sheared_start(n_rx, lv, j - di)
                maps[(j, start)] = engine.stc_map(
                    frames[j], start, lv, engine.relative_offsets(start, lv)
                )
            stack = transmitter_synthetic_stack(engine, maps, anchors, di, cache.n_levels)
            kept, detail = usable_shots_dyn(engine, anchors, di, cache.n_levels, lv)
            if detail.get("reason"):
                kept_lo += 1
            if stack is None:
                continue
            widths_at[lv] = {c: width(stack, slowness, c) for c in (0.6, 0.75, 0.9)}
        for c in (0.6, 0.75, 0.9):
            seq = [(widths_at[lv][c] if lv in widths_at else 0.0) for lv in levels]
            bad = [(levels[i], levels[i + 1], seq[i], seq[i + 1])
                   for i in range(len(seq) - 1)
                   if seq[i] < seq[i + 1] - 4.0]
            if bad:
                violations[c].append((di, depths[di], bad))

    total = len(sample)
    for c in (0.6, 0.75, 0.9):
        rate = 100 * len(violations[c]) / total
        print(f"contour {c}: {len(violations[c])}/{total} depths ({rate:.0f}%) show an adjacent-level T inversion")
        for di, d, bad in violations[c][:8]:
            detail = "; ".join(f"L{a} vs L{b}: {w0:.0f} < {w1:.0f}" for a, b, w0, w1 in bad)
            print(f"   idx {di} ({d:.0f} m): {detail}")
    conn.close()


def usable_shots_dyn(engine, anchors, depth_index, n_depth, levels):
    from petrophysics.acoustic.modes import usable_shots

    return usable_shots(engine, anchors, depth_index, n_depth, levels=levels)


if __name__ == "__main__":
    main()
