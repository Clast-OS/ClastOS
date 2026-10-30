"""Quantify R-mode ridge-width ordering across many real depths.

At each sampled depth compute the in-band 0.6/0.75/0.9 contour widths of the
R-mode map for levels 3/5/7/9/11 and count how often the physically expected
decreasing order (wider for fewer levels) is violated between adjacent level
choices.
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

    from petrophysics.acoustic import STCEngine, STCParams, receiver_map

    levels = (3, 5, 7, 9, 11)
    engines = {lv: STCEngine(cache.geometry(), STCParams(nrsa=lv, nshots=lv)) for lv in levels}
    slowness = np.asarray(engines[3].slowness, dtype=float)
    depths = np.asarray(cache.depth_m)

    sample = sorted(set(int(i) for i in np.linspace(100, cache.n_levels - 100, 60)))
    violations = {threshold: [] for threshold in (0.4, 0.6, 0.75, 0.9)}
    for di in sample:
        frame = engines[7].filter_gather(np.asarray(cache.waveforms[di]))
        previous: dict[float, float] | None = None
        widths_at = {}
        for lv in levels:
            m = receiver_map(engines[lv], frame)
            widths_at[lv] = {c: width(m, slowness, c) for c in (0.4, 0.6, 0.75, 0.9)}
        for c in (0.4, 0.6, 0.75, 0.9):
            seq = [widths_at[lv][c] for lv in levels]
            bad = [(levels[i], levels[i + 1], seq[i], seq[i + 1])
                   for i in range(len(seq) - 1)
                   if seq[i] < seq[i + 1] - 4.0]  # 4 µs/ft = twice the grid step
            if bad:
                violations[c].append((di, depths[di], bad))

    total = len(sample)
    for c in (0.4, 0.6, 0.75, 0.9):
        rate = 100 * len(violations[c]) / total
        print(f"contour {c}: {len(violations[c])}/{total} depths ({rate:.0f}%) show an adjacent-level inversion")
        for di, d, bad in violations[c][:6]:
            detail = "; ".join(
                f"L{a} vs L{b}: {w0:.0f} < {w1:.0f}" for a, b, w0, w1 in bad
            )
            print(f"   idx {di} ({d:.0f} m): {detail}")
    conn.close()


if __name__ == "__main__":
    main()
