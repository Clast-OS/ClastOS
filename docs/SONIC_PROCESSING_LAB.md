# Sonic Processing Lab

Acoustic waveform formatting from loaded DLIS files or waveforms already stored
in the project database, plus slowness-time-coherence (STC) processing for
SonicScanner data. The algorithm is a port of the standalone pipeline in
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
project DB ──► waveform_cache_from_dataset ──► in-memory AcousticCache
                                                        │
                                     workflow_acoustic.run_stc
                                          │            │
                        R mode: nrsa-subarray   T mode: sheared shot map
                              map average            stack (FIG-55)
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
processing no longer requires the original DLIS on disk.

The lab exposes those rows through `GET /sonic/database`, a nested
wells → datasets → channels catalog that mirrors the Scope Oracle's universe
shape. `DatabaseWaveformPicker` drives three linked selects from it (well,
dataset, waveform channel) without flattening the hierarchy; picking a channel
sets `datasetId` + `waveformChannel` on the source and the lab opens it
directly. Depths are converted from project units to metres by
`waveform_cache_from_dataset`, and only 3-D `(levels, receivers, samples)`
channels are marked `processable`; flat arrays still appear in the picker with
the reason they cannot be run.

The header toggle switches the Source section between **DLIS file** (vault file
or upload) and **Project database** (the picker). The vault-file path is
unchanged, and the DLIS-only actions (`inspect`, `extract`, `cache/delete`) are
hidden in database mode; calling them with a `datasetId` returns a plain-English
"already loaded in the project database" error instead of re-extracting.
Database runs hand the in-memory cache to the job (no cache directory is
written), so they stay single-process.

### Lab dashboard

The interactive lab follows the standalone page
`~/Side_Projects/PINN/Acoustic_Processing/main_stc_RT_fast.html` component for
component; the vendor image plot is the only panel intentionally left out.
Vendor `DTCO`/`DTSM` curves still appear as dashed reference overlays on the
maps and log tracks.

- **Control rail** — depth slider and numeric entry, then numbered Filter, STC
  processing, Tracking, and Display groups. Every control is a paired number
  field and range slider. Only parameters the backend consumes are exposed;
  panel gamma is display-only. `Reprocess logs` queues a new run.
- **Gather** — one depth, all receivers. Receiver 1 is at the bottom (uphole of
  the transmitter), time runs left-to-right, and dashed cyan/yellow lines show
  the R-mode P/S pick moveout.
- **R/T maps** — two coherence maps side by side with inferno contrast,
  contours at ρ = 0.6/0.75/0.9, the green head-wave search band, pick gates, and
  vendor reference lines. Both maps are fetched for the selected depth, so T
  can show a shot-QC rejection instead of blocking R.
- **Projection ρ(s)** — maximum in-band coherence over slowness at the current
  depth, with P/S bands shaded, the coherence threshold marked, live R/T pick
  dots, acceptance badges, and the pick/ρ/τ table with optional vendor Δ.
- **R/T log tracks** — continuous depth tracks with the coherence image, white
  P/S traces, dashed vendor curves, a shared earth axis, and a draggable cursor.
  Both tracks draw at the depth the backend committed (the frame TDEP index)
  — no display-only offset is applied, so the tracks always agree with the
  curves saved in the project database. Clicking or dragging either track
  selects the depth used by every other panel.
- **Run payloads** — after a run finishes the lab loads projection and picks for
  every mode in the run summary, so the tracks and projection table stay in
  sync without a tab switch. Changing parameters leaves the last run visible but
  marks it stale until `Reprocess logs`.

### Why the map is reduced per depth

The full STC cube for 5948 levels is ~494 MB. Only two 1-D products are used for
picking: `map[:, inband].max(axis=1)` and `map.argmax(axis=1)`. Reducing inside
the depth loop reproduces the reference picks exactly and keeps steady-state
memory near 8 MB per mode. The lab's coherence-map view recomputes a single
depth's full grid on demand, so no cube is ever retained.

## Units and geometry

| Quantity | Value |
| --- | --- |
| Sample interval | `dt_us` from the cache manifest (real files: the DLIS-declared waveform step, e.g. 20 µs; fixture-defined default 10 µs) |
| Samples per waveform | `n_samples` from the manifest (any count; real files: e.g. 1000; fixtures use 512) |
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

- **R (receiver)** — Figure 54 exactly: at the fixed output depth, process
  `NRSA` moving physical receiver sub-arrays, each containing `NRSA` traces.
  For NRSA 7 the tool-position sequence is R7–R13, R6–R12, …, R1–R7: 49
  measurements. Their coherence maps are averaged. The output depth is the
  receiver midpoint of the central sub-array.
- **T (transmitter)** — Figure 55 exactly: process `NRSA` moving receiver
  sub-arrays at `NRSA` transmitter positions, again `NRSA²` measurements.
  Their coherence maps are averaged and the output depth is the midpoint of
  the first and last transmitter firing depths. There is no first-break
  alignment or fallback to another geometry.
- **RT** — both, used for the agreement check (`rt_tol`, default 8 µs/ft).

### MSTC aperture (one user decision)

The lab selector is the physical `NRSA` aperture and offers **3 / 5 / 7 / 9 /
11 / Full**. `Full` means 13 positions. The selected count is applied directly
to both modes and makes a square processing block: 3→9, 5→25, 7→49, 9→81,
11→121, Full→169 trace measurements. The legacy `nshots` setting is retained
only so older saved lab documents can be read; the lab keeps it synchronized
with `NRSA` and it no longer changes the coherence construction.

The physical receiver window is centred on the tool reference receiver, which
makes the receiver path deterministic when the user has not selected a separate
window. T-mode has no output at an edge that cannot supply its full `NRSA`
transmitter aperture; it never pads or repeats records.

### MSTC gather engine (data-array layer)

`backend/petrophysics/acoustic/mstc.py` is the reusable array-selection layer
under multi-shot STC. It is pure numpy: no filtering, picking, or database IO.

- `MstcConfig` is the configuration controller. It resolves `nrsa` from
  `3 / 5 / 7 / 9 / 11 / "Full"` (`"Full"` = all 13 receivers) and validates the
  1-based `start_rx_index` against `1 .. 13 - NRSA + 1` on every update.
- `gather_mstc_matrix(...)` returns `MstcGather`, a `(NRSA, n_samples)` matrix
  plus `z_out_m` (and `relative_offsets_ft`, the axis the µs/ft STC kernel
  consumes).
- **R-Mode** stacks `NRSA` contiguous physical receiver sub-arrays at the
  `NRSA` moving tool positions, producing an `NRSA x NRSA` block. Its output
  uses the central sub-array midpoint spacing.
- **T-Mode** stacks the same `NRSA x NRSA` moving receiver block across the
  transmitter positions; `z_out` is the midpoint of the active firing depths.
- T-mode refuses incomplete apertures at the top and bottom of the log instead
  of zero-padding or repeating edge shots. `MstcConfig.valid_depth_indices`
  enumerates safe output levels.

Binding it to a loaded cache is direct because the cache already carries the
waveform tensor, depth axis, and vendor receiver table:

```python
from petrophysics.acoustic import MstcConfig, MstcWaveformSet

volume = MstcWaveformSet(cache.waveforms, cache.depth_m, cache.sp_m)
config = MstcConfig(mode="T-Mode", nrsa="Full")
matrix, z_out = config.gather(volume, depth_index=di)
```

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
- **No AIC first-break overlay.** The dashed gather lines are the P/S pick
  moveout, not automatic first breaks. The AIC/joint-RANSAC picker was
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
vault file (`vaultFileId`), a direct upload (`tempId` from
`/sonic/inspect-upload`), or waveforms already loaded in the project database
(`datasetId`, plus an optional `waveformChannel`). Exactly one source may be
set per request.

| Route | Purpose |
| --- | --- |
| `GET /sonic/database` | Nested wells → datasets → waveform channels catalog for the picker |
| `POST /sonic/inspect` | Header-only report: frames, waveform channels, geometry (DLIS only) |
| `POST /sonic/inspect-upload` | Store a base64 DLIS, then inspect it |
| `POST /sonic/extract` | Build or reuse the waveform cache (DLIS only) |
| `POST /sonic/waveform-info` | Cached geometry, depth range, receiver offsets (`sp_m`), and `ref_receiver` |
| `POST /sonic/section` | Raw gathers around a depth (wiggle display) |
| `POST /sonic/map` | One depth's 236×44 coherence map |
| `POST /sonic/vendor` | Vendor slowness curves for QC comparison |
| `POST /sonic/run` | Queue an STC job |
| `GET /sonic/job/{id}` | Status, progress, summary |
| `GET /sonic/job/{id}/projection` | Depth × slowness image |
| `GET /sonic/job/{id}/picks` | Pick log for one mode |
| `POST /sonic/job/{id}/commit` | Write a finished run's picks as versioned curves |
| `POST /sonic/job/{id}/cancel` | Cooperative cancel |
| `POST /sonic/cache/delete` | Drop the cache so the next call re-extracts (DLIS only) |

### Output curves

Every written STC curve carries `curves.curve_group = 'SONIC_LAB'`, so the
project browser nests the outputs under a `SONIC_LAB` group inside their
dataset (dataset → SONIC_LAB → curves). Where the curves land depends on the
source: database sources save into the same dataset the waveforms came from
(the lab passes its `dataset_id` through); vault files and uploads have no
source dataset, so a run creates or reuses the named dataset (`Sonic STC` by
default). The group is stamped on the persist path
(`workflow_acoustic.persist_curves`), so the lab run, the later commit, and
the workflow node all behave the same.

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
family, offer dipole-only channels, or carry a waveform geometry other than
13 receivers × any sample count are rejected with the reason in the run error.
The waveform sample interval is taken from the DLIS-declared channel step when
available and echoed in the cache manifest as `dt_us_declared`, so the lab's
STC time axis follows the real recording, not an assumed 10 µs.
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
the file or dataset, frame, channel, mode, and STC parameters from the
formatter wired to its waveform port (`editor/openSonicLab.ts`). An existing
lab tab for the same file — or the same dataset, for database-backed
waveforms — is focused instead of duplicated.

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
| `test_sonic_lab_api.py` | HTTP surface, job lifecycle, cache metadata |
| `SonicLabView.test.tsx` | Source flow, paired map/run payloads, parameter mapping |
| `SonicControlPanel.test.tsx` | Number/slider controls, depth seek, output settings |
| `sonicDisplay.test.ts` | Profile reduction, pick lookup, mode discovery, projection palette |
| `DatabaseWaveformPicker.test.tsx` | Linked well/dataset/channel picking |
