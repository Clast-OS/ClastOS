# Sonic Processing Lab

Acoustic waveform formatting from loaded DLIS files and
slowness-time-coherence (STC) processing for SonicScanner data. The algorithm is
a port of the standalone pipeline in
`~/Side_Projects/PINN/Acoustic_Processing/build_main_stc_RT_fast.py`; the
bit-identity gate below is what keeps the two honest.

Two entry points share one implementation:

- **Sonic Processing Lab** (`src/renderer/features/sonic-lab/`) — interactive
  panel registered in `PLOT_REGISTRY` under Analysis.
- **Workflow nodes** — `acoustic_format` and `acoustic_stc`.

Both call `backend/services/workflow_acoustic.py`, which calls the pure compute
package `backend/petrophysics/acoustic/`.

## Pipeline

```
vault DLIS ──► acoustic_store.ensure_cache ──► <project>/acoustic_cache/<key>/
                                                    waveforms.npy   int16 (n, 13, 512)
                                                    depth_m.npy     float64
                                                    <vendor>.npy    float32
                                                    manifest.json
                                                        │
                                     workflow_acoustic.run_stc
                                          │            │
                              R mode: 7 subarray maps   T mode: ±3 shot stack
                                          │            │
                                     reduce to 1-D profile + tau
                                          │
                                   picks.track (median despike, P/S gates)
                                          │
                     STC_P_*, STC_S_*, *_COH_*, *_TAU_*, STC_RT_* curves
```

### Why `.npy` and not a new store

The project already owns its folder and the data is a single fixed-shape
tensor. `.npy` + a manifest gives memory-mapped reads, no new dependency, and a
cache that is trivially inspectable. `manifest.json` records sha256, size, and
mtime so a changed source file re-extracts rather than serving stale traces. It
also pins the extraction parameters (frame, channel, depth channel, sample
interval, reference receiver); changing any of them re-extracts rather than
silently serving a cache built for a different array.

### Waveforms in the project database

`/load/commit` also persists every multi-sample DLIS channel into the
`waveform_channels` project table (one row per channel: int16 raw counts or
float32 little-endian BLOBs, plus float64 depths in project units and the
untouched originals). `services/waveform_store.py` owns that table;
`services/waveform_lab.py` `waveform_cache_from_dataset(conn, dataset_id)`
rebuilds the in-memory `AcousticCache` the STC kernel reads, straight from
the database — the same contract the vault-file cache produces — so
processing no longer requires the original DLIS on disk. The vault-file cache
path stays the default for now; the DB bridge is the storage-side contract
later lab work consumes.

### Why the map is reduced per depth

The full STC cube for 5948 levels is ~494 MB. Only two 1-D products are used for
picking: `map[:, inband].max(axis=1)` and `map.argmax(axis=1)`. Reducing inside
the depth loop reproduces the reference picks exactly and keeps steady-state
memory near 8 MB per mode. The lab's coherence-map view recomputes a single
depth's full grid on demand, so no cube is ever retained.

## Units and geometry

| Quantity | Value |
| --- | --- |
| Sample interval | 10 µs (`DT_US`) |
| Samples per waveform | 512 (`NS`) |
| Receivers | 13 (`NRX`), reference R7 = index 6 |
| Receiver offsets | `SONICSCANNER_SP_M`, 0.1524 m pitch |
| Depth conversion | `raw * 0.1 * 0.0254` — two steps, not a collapsed constant |
| Slowness grid | 30…500 µs/ft, step 2 (236 points) |
| Time grid | 540…5184 µs, step 108 (44 points) |
| Search band | 900…3860 µs (`sb_off`, `sb_w`) |
| Filter | 3000–16101.5 Hz, 69 taps, fs = 100 kHz |

Slowness is always **µs/ft**, matching the `sonic_dt` canonical unit. Vendor
`DTCO`/`DTSM` are comparison-only: they never seed a pick, a gate, or a prior.

## Modes

- **R (receiver)** — seven overlapping subarrays of seven receivers; each map is
  referenced to its shallowest receiver, then averaged.
- **T (transmitter)** — the centred subarray around R7, stacked over a ±3 depth
  shot window after shifting each shot to the median first-break anchor.
- **RT** — both, used for the agreement check (`rt_tol`, default 8 µs/ft).

## Picking gates

In evaluation order, a candidate is rejected as:

1. `weak` — coherence below `coh_thr` (0.35).
2. `mud` — slowness ≥ `mud_dt` (200 µs/ft).
3. `t0lo` / `t0hi` — intercept `tau - s*ZREF` outside `[-300, +1000]` µs.
4. `band` — outside the P (40–200) or S (200–500) band.
5. `vpvs` — Vp/Vs outside 1.4–3.5.
6. `jump` — the median filter moved the pick by more than the spike threshold.

Every rejection is counted in the run summary by reason.

## Known limitations

- **Shear is a null on monopole data.** C0009A main: R.P 5746/5948,
  T.P 5895/5948, S 0/5948. The S band picks noise and is rejected by the Vp/Vs
  gate, which is the correct behaviour. Dipole DSTC on WFA5/WFA6 is the follow-up.
- **No first-break overlay in the wiggle view.** The AIC/joint-RANSAC picker was
  deliberately left out of scope; adding it would create a second, untested
  picker.
- The lab is desktop-only.

## Bit-identity gate

`backend/tests/test_petrophysics_acoustic_fixtures.py` is the correctness gate.
Fixtures under `backend/tests/fixtures/acoustic/` are produced by executing the
**original** script's definitions (not the port), so the gate is independent of
the code it validates.

- `synthetic_small.npz` — 8 depths, in-band 5 kHz Ricker, 120 µs/ft.
- `c0009a_slice_64.npz` — 64 interior depths of the real main DLIS, with the
  full 236×44 maps for four depths.

Regenerate with the PINN virtualenv (it has the reference script and `zarr`):

```bash
cd ~/ClastOS
~/Side_Projects/PINN/.venv/bin/python scripts/make_acoustic_fixtures.py
```

The real-file extraction test is opt-in:

```bash
CLASTOS_ACOUSTIC_DLIS=/path/to/main.dlis \
  python3 -m pytest tests/test_acoustic_store.py -q
```

## API

All routes are under `/sonic` (`backend/api/sonic_lab.py`). Sources can be a
vault file (`vaultFileId`) or a direct upload (`tempId` from
`/sonic/inspect-upload`).

| Route | Purpose |
| --- | --- |
| `POST /sonic/inspect` | Header-only report: frames, waveform channels, geometry |
| `POST /sonic/inspect-upload` | Store a base64 DLIS, then inspect it |
| `POST /sonic/extract` | Build or reuse the waveform cache |
| `POST /sonic/waveform-info` | Cached geometry and depth range |
| `POST /sonic/section` | Raw gathers around a depth (wiggle display) |
| `POST /sonic/map` | One depth's 236×44 coherence map |
| `POST /sonic/vendor` | Vendor slowness curves for QC comparison |
| `POST /sonic/run` | Queue an STC job |
| `GET /sonic/job/{id}` | Status, progress, summary |
| `GET /sonic/job/{id}/projection` | Depth × slowness image |
| `GET /sonic/job/{id}/picks` | Pick log for one mode |
| `POST /sonic/job/{id}/commit` | Write a finished run's picks as versioned curves |
| `POST /sonic/job/{id}/cancel` | Cooperative cancel |
| `POST /sonic/cache/delete` | Drop the cache so the next call re-extracts |

Heavy work never runs on the request thread: extraction is a separate call and
STC runs in `services/acoustic_jobs.py`. Under the frozen bundle the pool uses
`spawn`, so `main_packaged.py` calls `multiprocessing.freeze_support()` before
starting uvicorn.

## Workflow nodes

`acoustic_format` (**Acoustic Formatter**, Computation) consumes a `scope` and
emits `acoustic_waveform` + `run_summary`. It is deliberately not a file picker:
ClastOS already loads DLIS files through the normal data-loading path, so the
formatter finds the DLIS committed for the well in scope, detects the acoustic
tool (`MAXS`/`MAPC`/`EDTC` from the DLIS tool block) and the waveform arrays
actually present, and only then builds the cache. Files that name another tool
family, offer dipole-only channels, or carry an array geometry other than
13 receivers × 512 samples are rejected with the reason in the run error.
Tool metadata is advisory: a file without a tool block still formats when it
carries the SonicScanner far-monopole `WFA3_MONO` array.

`acoustic_stc` (**Sonic STC**, Computation) consumes `acoustic_waveform` and
emits `curve_float` (P slowness), `curve_float` (P coherence), `acoustic_map`,
and `run_summary`.

`acoustic_stc` defaults to `execution: "async"` and returns a job handle.
Set `execution: "sync"` when a downstream node must read the curve in the same
run; `/workflow/run` holds the database lock for the whole request, so a sync
STC over thousands of levels blocks every other writer.

Double-clicking either node on the canvas opens the Sonic Processing Lab seeded
with what the workflow knows: the formatter opens the DLIS its last run
resolved (or an empty picker before the first run), and the STC node inherits
the file, frame, channel, mode, and STC parameters from the formatter wired to
its waveform port (`editor/openSonicLab.ts`). An existing lab tab for the same
file is focused instead of duplicated.

Curve output (14 curves for RT):

```
STC_P_R   STC_P_COH_R   STC_P_TAU_R   STC_S_R   STC_S_COH_R   STC_S_TAU_R
STC_P_T   STC_P_COH_T   STC_P_TAU_T   STC_S_T   STC_S_COH_T   STC_S_TAU_T
STC_RT_DIFF   STC_RT_FLAG
```

`services/curve_family.resolve_family` maps `STC_P_*` → `SONIC_DTC` and
`STC_S_*` → `SONIC_DTS`; the RT QC pair stays `OTHER`. All curves from one run
land in a single dataset (`target=None`, get-or-create).

## Tests

| File | Covers |
| --- | --- |
| `test_petrophysics_acoustic_stc.py` | Filter, STC kernel, plans, maps |
| `test_petrophysics_acoustic_picks.py` | Gates, tracking, gaps, median filter |
| `test_petrophysics_acoustic_fixtures.py` | Bit-identity against the reference |
| `test_acoustic_store.py` | Units, manifest invalidation, mmap handle, tool/channel capability gate |
| `test_workflow_acoustic.py` | Params, curve shaping, nodes end to end |
| `test_sonic_lab_api.py` | HTTP surface, job lifecycle |
