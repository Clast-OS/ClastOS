"""Ad-hoc diagnostic: R/T coherence-ridge widths on the REAL project data.

Reads the stored waveform channel straight from the project DuckDB
(read-only), rebuilds the lab's cache handle and computes receiver/transmitter
maps at a few depths for each level choice, printing in-band ridge widths,
window geometry and the usable-shot gate detail — so an ordering anomaly
shows up numerically instead of as "the maps look random".
"""
from __future__ import annotations

import shutil
import sys
from pathlib import Path

import duckdb
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))

DB = Path("/Users/evaristo_ariza/test/ProjectsFolder/Test/project.duckdb")


def ridge_width(coh: np.ndarray, slowness: np.ndarray, level: float) -> tuple[float, float, float]:
    """(width, centre slowness, peak) of coherence >= level, collapsed in time."""
    col_peak = coh.max(axis=1)
    above = np.where(col_peak >= level)[0]
    centre = float(slowness[int(np.argmax(col_peak))])
    peak = float(col_peak.max())
    if above.size == 0:
        return (0.0, centre, peak)
    return (float(slowness[above[-1]] - slowness[above[0]]), centre, peak)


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
    rows = conn.execute(
        "SELECT wc.dataset_id, wc.channel_name, wc.shape, wc.n_levels,"
        " wc.depth_from, wc.depth_to"
        " FROM waveform_channels wc WHERE wc.is_active = TRUE"
        " ORDER BY wc.n_levels DESC"
    ).fetchall()
    for row in rows:
        print("channel:", row)

    candidates = [row for row in rows if row[1] == "WFA3_MONO"]
    if not candidates:
        raise SystemExit("no WFA3_MONO row")
    dataset_id, channel_name = candidates[0][0], candidates[0][1]

    from services.waveform_lab import waveform_cache_from_dataset

    cache = waveform_cache_from_dataset(conn, dataset_id, channel_name=channel_name)
    depths = np.asarray(cache.depth_m)
    print(f"levels={cache.n_levels} receivers={cache.n_receivers} samples={cache.n_samples}")
    print(f"dt_us={cache.dt_us} sp_m={cache.sp_m.round(3)}")
    print(f"depth {depths[0]:.2f}..{depths[-1]:.2f}  step min={np.diff(depths).min():.4f} max={np.diff(depths).max():.4f} median={np.median(np.diff(depths)):.4f}")

    choose = [int(round(i)) for i in np.linspace(0, cache.n_levels - 1, 5)]
    choose = sorted(set(choose))

    from petrophysics.acoustic import (
        STCEngine,
        STCParams,
        receiver_map,
        sheared_start,
        shot_indices,
        transmitter_synthetic_stack,
        usable_shots,
    )

    for nrsa in (3, 5, 7, 9, 11):
        engine = STCEngine(cache.geometry(), STCParams(nrsa=nrsa, nshots=nrsa))
        print(f"\n=== level {nrsa} (nrsa={nrsa}, nshots={nrsa}) ===")
        for di in choose:
            if di < 0 or di >= cache.n_levels:
                continue
            frames = {}
            anchors = {}
            for j in shot_indices(di, cache.n_levels, cache.n_levels if False else 13):
                frames[j] = engine.filter_gather(np.asarray(cache.waveforms[j]))
                anchors[j] = engine.anchor(frames[j])
            r_map = receiver_map(engine, frames[di])

            maps = {}
            n_rx = engine.geometry.n_receivers
            for j in shot_indices(di, cache.n_levels, 13):
                start = sheared_start(n_rx, nrsa, j - di)
                maps[(j, start)] = engine.stc_map(
                    frames[j], start, nrsa, engine.relative_offsets(start, nrsa)
                )
            synthetic = transmitter_synthetic_stack(engine, maps, anchors, di, cache.n_levels)
            kept, detail = usable_shots(engine, anchors, di, cache.n_levels)

            slowness = np.asarray(engine.slowness, dtype=float)
            r_line = "  ".join(
                f"w{lv}={ridge_width(r_map, slowness, lv)[0]:6.1f}" for lv in (0.6, 0.75, 0.9)
            )
            def widths(m):
                return "  ".join(
                    f"w{lv}={ridge_width(m, slowness, lv)[0]:6.1f}" for lv in (0.6, 0.75, 0.9)
                )
            anchor_line = "  ".join(f"{float(anchors.get(j, np.nan)):.0f}" for j in shot_indices(di, cache.n_levels, 13))
            print(
                f"  idx {di:4d} ({depths[di]:8.2f} m)"
                f" | R peak={ridge_width(r_map, slowness, 0.6)[2]:.2f} {r_line}"
                f" | T peak={(ridge_width(synthetic, slowness, 0.6)[2] if synthetic is not None else 0):.2f}"
                f" {widths(synthetic) if synthetic is not None else '—'}"
                f" | kept={len(kept)}/{len(detail['window'])} reason={detail.get('reason')}"
                f" | anchors≈[{anchor_line}]"
            )
    conn.close()


if __name__ == "__main__":
    main()
