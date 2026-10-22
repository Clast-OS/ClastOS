# SONIC PROCESSING LAB — Implementation Plan

**Status:** Draft for review · **Date:** 2026-10-20 · **Scope:** Massive (backend pure-compute + services + workflow nodes + API + new renderer feature)

---

## 1. Goal

Bring SonicScanner **acoustic waveform** processing (DLIS waveform extraction → slowness-time-coherence (STC) → depth-indexed slowness curves + projections) into ClastOS as:

1. **A workflow node pair** — `acoustic_format` (Acoustic Formatter: resolve the DLIS already loaded for the well, detect the sonic tool and waveform arrays, cache the gathers) + `acoustic_stc` (STC processing), producing curves that live in the normal ClastOS data model (canvas, crossplot, LAS export).
2. **A "Sonic Lab" visualization panel** — interactive waveform section, wiggle display, STC coherence maps, picks log, and projection view.

## 2. Resolved decisions (locked 2026-10-20)

| # | Decision | Choice | Consequence for the plan |
| --- | --- | --- | --- |
| D1 | Lab scope | **Full Sonic Lab panel + workflow nodes** | Phase 6 is in scope in full: section, wiggle, coherence map, picks log, projection |
| D2 | STC algorithm | **Production R/T only** (`build_main_stc_RT_fast.py`) | Phase 1 ports R+T modes, physics gates, tracking, projections. The simplified `sonic_scanner_process.py` semblance and its AIC first-break picker are **out of scope** |
| D3 | Waveform storage | **Project-folder `.npy` cache** | Phase 2 as written. No zarr, no DuckDB blob table, no new dependency |
| D4 | Execution model | **Async job runner** | Phase 5 gains `services/acoustic_jobs.py`; Phase 4's node runs through the job runner; `freeze_support()` added to `main_packaged.py` |
| D5 | DLIS source | **Loaded well + optional direct upload** | The Acoustic Formatter takes a `scope`, finds the DLIS committed for that well (vault file via the loaded dataset), and gates on tool name + waveform availability. The Lab keeps a direct upload for files that are not in the project. The old standalone `acoustic_dlis_load` file picker is removed |

### D4 detail — async job runner

**New:** `backend/services/acoustic_jobs.py`

```
class AcousticJobStore:
    submit(kind, fn) -> job_id          # runs fn on a ThreadPoolExecutor
    get(job_id) -> {status, progress, result, error, started_at, finished_at}
```

- The thread orchestrates; the **compute** happens in a `ProcessPoolExecutor` with the **`spawn`** context.
- Workers receive **only chunk bounds** (`lo`, `hi`) plus the cache path and the params dict; each worker `mmap`s `waveforms.npy` with `numpy.load(..., mmap_mode='r')`. No arrays are pickled.
- `multiprocessing.freeze_support()` must be called in `backend/main_packaged.py`'s `__main__` block before `uvicorn.run(...)` — the PyInstaller bundle cannot use `fork`.
- Progress is reported per completed chunk (`chunks_done / chunks_total`).

**Thread-guard interaction (important):** `backend/thread_guard.py` pins `OMP_NUM_THREADS`/`OPENBLAS_NUM_THREADS`/`MKL_NUM_THREADS`/`VECLIB_MAXIMUM_THREADS`/`NUMEXPR_NUM_THREADS` to `1` at import time. numpy therefore contributes **no** internal parallelism — the process pool is the only parallelism, and the worker count should be `min(10, cpu_count() - 1)` exactly as the original uses. Do not "optimize" the thread guard.

### D2 consequence — what is *not* ported

- `sonic_scanner_process.py`'s `stc_map()` (integer-shift, per-depth semblance) — superseded by the production kernel.
- `sonic_scanner_process.py`'s `aic_pick` / `pick_depth` / `joint_fit` (Maeda AIC + joint array RANSAC) — **not ported**. The production pipeline gets its picks from the STC profile, not from trace-level first breaks.
- Consequently the **wiggle view** in the Sonic Lab shows the 13 raw receiver traces *without* first-break markers; the picks that do exist are the STC slowness picks shown on the coherence map and the picks log. If first-break markers are wanted on the wiggle later, that is a follow-up, not v1.
- `build_synthetic_stc*.py`, `build_3d_deviated_stc.py`, `plot_3d_deviated_stc_depth.py` — dev/synthetic tooling, not ported.

## 3. Source material (already exists, outside ClastOS)

`~/Side_Projects/PINN/Acoustic_Processing/` — a working, validated STC pipeline. Two independent implementations:

| File | Role | Maturity |
| --- | --- | --- |
| `build_main_stc_RT_fast.py` (1601 L) | **Production STC** — receiver mode (R) + transmitter mode (T), physics gates, depth tracking, projections. Bit-identical to the 84 KB reference `build_main_stc_RT.py`. | Validated; runs 5948 depths in ~60 s on 10 procs |
| `sonic_scanner_process.py` (437 L) | **Simplified STC** — per-depth semblance with integer shifts, AIC first-break picking (joint array-AIC + RANSAC), DT log vs `DTCO` comparison. | Standalone exploration script; ~6 min |
| `build_stc_store.py` (625 L) | DLIS → zarr waveform store. Single-pass `frame.curves()` read (dlisio rescans per call). 14 s for the 1.35 GB file. | Validated bit-identical to the DLIS path by `_verify_store_vs_dlis.py` |
| `export_stc_dlis.py`, `export_stc_proj_dlis.py` | Output: 2-frame DLIS with picks (18 + 16 channels) and a vendor-SPJ-style projection DLIS | Read-back verified bit-exact |
| `_bench_stc.py` … `_bench_stc4.py` | Kernel optimization lineage: 22.4 ms/map → 7.0 ms/map, all bit-identical | The license for the fast kernel |
| `run_stc_pipeline.py` | 4-stage orchestrator (extract → STC → picks DLIS → projections DLIS) | CLI reference |
| `optimize_stc_params.py` | Parameter provenance (13-config sweep on synthetic data) | Explains the chosen defaults |

**Data** (`~/Side_Projects/PINN/SONIC_DATA/C0009A/`):

- `raw/main/319-C0009A_RUN2Main_FMI_EMS_MAXS_MAPC.DLIS` — 1.35 GB, 5 frames / 1247 channels
- `raw/repeat/319-C0009A_RUN2Repeat_FMI_EMS_MAXS_MAPC.DLIS` — 82 MB
- Frame `60B` (`BOREHOLE-DEPTH`, index `TDEP`), 132 channels, 5948 levels, 2755.85–3662.17 m
- Waveform channel `WFA3_MONO` — `[1, 13, 512]` int16 @ 10 µs (far monopole). Also `WFA2/WFA3` (multi-frequency), `WFA5/WFA6` dipoles, `DWF*` decimated
- Vendor truth curves: `DTCO`, `DTSM`, `DTCO3`, `DTSH3/5/6`, `SPJ3 [100]`, `SPJ5/6 [165]`, `PKSL3/5 [8]`

**Vendor reference** (for validation, not implementation): `319-C0009A_SonicScanner_process.dlis` (service-company processed), `319-C0009A_SonicScanner_ProcessingReport.pdf`, `319-C0009A_SonicScanner_SlownessTimeCoherence_200.zip`.

## 4. Recorded algorithm parameters (the port must reproduce these)

From `build_main_stc_RT_fast.py:79–126`:

```
Geometry   DT_US=10.0  NS=512  NRX=13  REF_RX=6 (R7)
           Z_FT = |SP_M| * 3.28084 → 10.78 .. 16.78 ft   (DZ_FT = 0.5)
           ZREF = 10.78 ft (intercept reference)   RX_MID = 13.78 ft
Filter     FIR windowed-sinc bandpass 3000–16101.5 Hz, 69 taps, Hamming, fs=100 kHz
STC        NRSA=7 (subarray size)   WIN_US=351 (35 samples)
           slowness grid 30→500 µs/ft step 2  (236 levels)
           time grid 540→5184 µs step 108       (44 levels)
           search band 900→3860 µs (offset 360, width 2960)
Gates      COH_THR=0.35   MUD_DT=200 µs/ft   T0 ∈ [-300, +1000] µs
           P band 40→200 µs/ft   S band 200→500 µs/ft   Vp/Vs ∈ [1.4, 3.5]
           R-vs-T flag threshold 8 µs/ft (report only)
Tracking   bottom → top;  P = memoryless "fastest strong peak";  S = prior-guided
Despike    NaN-aware median-5
```

Recorded results on C0009A main (5948 levels): R.P accepted 5746/5948, median bias −0.7 µs/ft vs vendor DTCO3; T.P accepted 5895/5948, median bias −1.8 µs/ft; |R−T| median 1.3 µs/ft; **S is an honest null (0/5948)** — the monopole sees no head-wave shear.

## 5. Target architecture

```
┌─ renderer ───────────────────────────────────────────────────────┐
│ features/sonic-lab/        NEW PLOT REGISTRATION (Analysis menu) │
│   WaveformSection · Wiggle · CoherenceMap · PicksLog · Projection │
│ features/workflow/editor/nodes/acoustic.ts   NEW NODE REGISTRY   │
└──────────────────────────────┬──────────────────────────────────┘
                               │ HTTP
┌─ api ─────────────────────────▼──────────────────────────────────┐
│ api/sonic_lab.py   NEW  (inspect · extract · section · map · run)│
└──────────────────────────────┬──────────────────────────────────┘
┌─ services ────────────────────▼──────────────────────────────────┐
│ services/workflow_acoustic.py   NEW  node orchestration          │
│ services/acoustic_store.py      NEW  DLIS → project cache        │
│ services/acoustic_jobs.py       NEW  (if async chosen)            │
└──────────────────────────────┬──────────────────────────────────┘
┌─ workflow ────────────────────▼──────────────────────────────────┐
│ workflow/nodes/acoustic.py     NEW  2 × NodeDef                  │
│ workflow/nodes/__init__.py     EDIT register                     │
│ workflow/validation.py         EDIT port compatibility            │
└──────────────────────────────┬──────────────────────────────────┘
┌─ petrophysics (PURE) ─────────▼──────────────────────────────────┐
│ petrophysics/acoustic/         NEW  numpy only, no IO/DB        │
│   params.py · stc.py · modes.py · picks.py · firstbreak.py       │
└──────────────────────────────────────────────────────────────────┘
```

Dependency direction follows `AGENTS.md:172–183` exactly: `api → services → petrophysics`, `workflow` uses its own internals.

## 6. Phase plan

### Phase 0 — Golden fixtures (do this FIRST)

Porting an algorithm whose correctness is defined by bit-identity needs a frozen reference.

**New:** `backend/tests/fixtures/acoustic/` with two committed `.npz` files:
- `synthetic_small.npz` — 8 depths × 13 rx × 512 samples + reference R/T maps, picks, profile
- `c0009a_repeat_slice.npz` — 64 real depths from the repeat DLIS + reference outputs

**New:** `scripts/make_acoustic_fixtures.py` — imports the ORIGINAL `build_main_stc_RT_fast.py` functions and writes the `.npz`. Run once, commit the output, script stays for provenance.

**Gate:** the port must reproduce these arrays with `np.array_equal`.

### Phase 1 — Pure STC compute (`backend/petrophysics/acoustic/`)

| File | Responsibility | Ported from |
| --- | --- | --- |
| `params.py` | `STCParams` dataclass, defaults, grid derivation, `SL`/`TI`/`WIN`/`INBAND` | `build_main_stc_RT_fast.py:79–126` |
| `stc.py` | `fir()`, `filt()`, `_plan()` cache, `stc_fast()` kernel | `:129–242` |
| `modes.py` | `receiver_mode()`, `transmitter_mode()` (shot QC + fractional τ alignment) | `:320–364` |
| `picks.py` | `local_maxima()`, `refine()`, `_why()` gates, `pickP()`, `guided()`, `medfilt()`, `track()` | `:410–503`, `:564–610` |
| `firstbreak.py` | AIC pick + joint array-RANSAC moveout fit | `sonic_scanner_process.py:105–276` |
| `__init__.py` | re-exports | — |

**Numerically identical to the source.** No IO, no DB, no FastAPI, numpy only (matching every other module in `backend/petrophysics/`).

**Memory decision (important):** the original materialises the full map cube — `5948 × 236 × 44 × float32 × 2 modes = 494 MB` in `SharedMemory`. The port reduces **per chunk**: compute map `(236, 44)` → profile `map[:, INBAND].max(axis=1)` → discard. Steady-state memory becomes `5948 × 236 × float32 = 5.6 MB` per mode. This is exact (the profile is literally what the original stores) and is what makes the frozen-app case viable. The full 2-D map for one depth is recomputed on demand for the lab display.

### Phase 2 — Waveform store (`backend/services/acoustic_store.py`)

Reads the SonicScanner DLIS with `dlisio` (already a dependency) and writes a **project-folder cache**:

```
<project>/acoustic_cache/<vault_file_id>/
  waveforms.npy     int16   (n, 13, 512)
  depth_m.npy       float64 (n,)
  dtco.npy          float32 (n,)     vendor compressional slowness
  dtsm.npy          float32 (n,)
  manifest.json     {source_sha256, source_size, source_mtime, frame,
                     waveform_channel, depth_channel, n_receivers,
                     n_samples, dt_us, tr_spacing_m, n_levels, tool, created_utc}
```

- **Single-pass read**: `frame.curves()` once for all channels (dlisio rescans the file per call — 8 s/channel otherwise).
- **Invalidation**: compare `source_sha256` + `size` + `mtime`; re-extract on mismatch.
- **Null convention**: raw DLIS null `-999.25`; float curves `<= 0 → NaN`; waveforms kept raw.
- **Depth**: `TDEP * 0.1 * 0.0254` m, ascending (sort applied to *all* arrays together, as the original does).

No new dependency — numpy `.npy` + JSON, `mmap_mode='r'` for cheap worker reads.

### Phase 3 — Service layer

**`backend/services/workflow_acoustic.py`** — orchestrates load → STC → curve dicts.

- `load_waveform(conn, config)` → handle `{cache_path, manifest, well_id, n_levels, depth_range}`
- `run_stc(conn, handle, params)` → `{picks: {R: {...}, T: {...}}, profiles: {R: (n,236), T: (n,236)}, summary: {...}}`
- `stc_curve_dicts(...)` → the `save_curve_output` contract:
  `{well_id, dataset_id, source_curve_id, curve_name, unit, measurement, depth[], value[], summary{}}`

**Output curves** (unit `us/ft`, matching ClastOS `sonic_dt` / `compressional_slowness`):

| Curve | Measurement | Notes |
| --- | --- | --- |
| `STC_P_R` | `sonic_dt` | R-mode despiked P slowness — the product curve |
| `STC_P_COHERENCE_R` | — | coherence at the P pick |
| `STC_P_TAU_R` | — | intercept time τ (µs) |
| `STC_S_R`, `STC_S_COHERENCE_R`, `STC_S_TAU_R` | `sonic_dts` | S mode (expected null for monopole) |
| `STC_P_T`, `STC_S_T` + coherence/τ | `sonic_dt`/`sonic_dts` | T-mode equivalents |
| `STC_RT_DIFF` | — | \|R−T\| disagreement, QC |
| `STC_RT_FLAG` | — | 1 where \|R−T\| > 8 µs/ft |

`resolve_family()` in `backend/services/curve_family.py` already maps `compressional slowness → SONIC_DTC`, so `STC_P_R` should be named so the PWLS property walk resolves it — **verify** the family resolution for the new names and add a `FAMILY_MAP` entry if it misses.

### Phase 4 — Workflow nodes

**New:** `backend/workflow/nodes/acoustic.py`

```
acoustic_format                        # Acoustic Formatter, Computation
  inputs : scope (scope)               # the loaded well(s); single well enforced
  outputs: waveform (acoustic_waveform), summary (run_summary)
  config : { channel:'', frame:'', depthChannel:'', sampleIntervalUs:10,
             refReceiver:6, forceReextract:false }

acoustic_stc
  inputs : waveform (acoustic_waveform)
  outputs: slowness (curve_float), coherence (curve_float),
           projection (acoustic_map), summary (run_summary)
  config : { mode:'RT'|'R'|'T', <all STCParams>, writeEnabled, curveName }
```

**Source resolution (not a file picker):** the formatter queries `vault_files`
joined to `datasets` for the scope well. Files linked to a dataset selected in
the scope rank first, then other loaded datasets, then vault files linked to
the well only. Each candidate is inspected header-first; the first one whose
tool name and waveform geometry pass `acoustic_store.acoustic_capability` is
formatted. Rejections are listed by file name and reason in the node error.
This keeps the formatter honest about its contract: ClastOS loads data once,
and acoustic preparation is a downstream step, not a second loader.

**Capability gate:** tool block names `MAXS`/`MAPC`/`EDTC` (SonicScanner) pass;
`DSI`/`XMAC` and other families fail with a plain reason. When the tool block is
missing, the channel inventory decides: a loadable `WFA3_MONO` with
13 receivers × 512 samples passes; dipole-only, multi-component, or shorter
monopole arrays fail with the specific geometry. The selected channel and frame
are passed to `open_waveform_cache`, so extraction always uses what was
validated.

**New port types** (must be added in **both** places or edges break):
- `backend/workflow/validation.py` → `COMPATIBLE` dict
- `src/renderer/features/workflow/editor/types.ts` → `PortType` union
- `src/renderer/features/workflow/editor/connectionValidator.ts` → `COMPATIBLE` map

**Register:** `backend/workflow/nodes/__init__.py` (`NODE_DEFS` dict), plus the
frontend registration in `editor/nodes/acoustic.ts` with
`scopeHints.autoAttachScope = true` so the palette drop brings its Scope.

**Curve target:** the handle carries the scope `well_id` (the vault link is
reported separately), because the STC output must land in the well the user
selected.

**Persistence:** `services/workflow_curve_output.save_curve_output` with `output_config.target = 'new'` and `dataset_name`. The handle carries `well_id` so `curve["well_id"]` is populated — `_dataset_id()` requires it.

**Execution (D4):** the node does **not** block. `execute()` submits the STC run to `services/acoustic_jobs.py` and returns a handle `{job_id, status: 'running'}`. The workflow run record completes immediately with the handle in the node's `summary` output; the frontend polls `/sonic/job/{job_id}` and refreshes the written curves when the job finishes. This keeps `/workflow/run` fast and lets the Sonic Lab panel share one job implementation.

### Phase 5 — API (`backend/api/sonic_lab.py`)

`router = APIRouter(prefix="/sonic", tags=["sonic"])`, registered in `backend/api/registry.py`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/sonic/inspect` | Given a vault file: list logical files, frames, channels, array geometry, waveform shapes. **This is the "acoustic DLIS loading" surface the lab uses to drive frame/channel choice.** |
| POST | `/sonic/inspect-upload` | Upload a DLIS directly for a quick look before it enters the project vault (D5). Returns a temp handle; mirrors capillary-pressure's upload flow. |
| POST | `/sonic/extract` | Build/refresh the project cache; returns the manifest |
| POST | `/sonic/waveform-info` | Cached geometry + depth range (the lab's "is there a cache?" probe) |
| POST | `/sonic/section` | Gathers around a depth, raw or anchored, for the variable-density section and the single-depth wiggle |
| POST | `/sonic/map` | STC coherence map at one depth — fast (~10 ms), powers the live map |
| POST | `/sonic/vendor` | Vendor DTCO/DTSM curves for visual QC |
| POST | `/sonic/run` | Submit a full run → `{job_id}` |
| GET | `/sonic/job/{job_id}` | Job status, progress, and result |
| GET | `/sonic/job/{job_id}/projection` | Depth × slowness image (the SPJ-style projection) |
| GET | `/sonic/job/{job_id}/picks` | Pick log for one mode |
| POST | `/sonic/job/{job_id}/commit` | Persist picks as versioned curves into a dataset |
| POST | `/sonic/job/{job_id}/cancel` | Cooperative cancel |
| POST | `/sonic/cache/delete` | Drop the cache so the next call re-extracts |

Shipped names are consolidated relative to the first draft: the draft's
`/sonic/stc/*` prefix became `/sonic/job/*` (the router already namespaces STC),
and `/waveform` + `/gather` folded into `/section` because the wiggle and the
section differ only in how many depths are requested. The rows above are the
surface a client should use.

**Error handling:** every route translates service failures to plain-English `HTTPException` messages, following `backend/api/errors.py` and `backend/services/service_errors.py`. `ActiveProjectRequiredError` → 400, missing file → 404, everything else → 400.

### Phase 6 — Renderer feature `src/renderer/features/sonic-lab/`

| File | Responsibility |
| --- | --- |
| `plotRegistration.ts` | `PlotRegistration` — `menuGroup: 'Analysis'`, icon `Waves`/`AudioWaveform` (Lucide) |
| `types.ts` | `SonicLabConfig` — file id, frame, channel, receiver, depth window, STC params, mode |
| `api.ts` | typed fetch wrappers |
| `store.ts` | zustand store (per-document config + data + job status) |
| `SonicLabView.tsx` | root; bridges `usePlotInstance` + properties context |
| `SonicLabProperties.tsx` | properties panel shell |
| `components/SourcePanel.tsx` | vault file picker → `/sonic/inspect` → frame/channel dropdowns |
| `components/ParamsPanel.tsx` | STC parameter controls (slowness/time grid, window, gates) |
| `components/WaveformSectionCanvas.tsx` | **Canvas 2D** variable-density section (depth × time). SVG is not viable at 5948 × 512. |
| `components/WiggleCanvas.tsx` | 13 receivers at one depth. **No first-break markers in v1** (D2) — the raw traces plus the R7 anchor time, which the production pipeline computes internally. |
| `components/CohherenceMapCanvas.tsx` | slowness × time heat map with pick markers + DTCO line |
| `components/PicksLogCanvas.tsx` | depth vs slowness log, R & T curves, vendor DTCO overlay |
| `components/ProjectionCanvas.tsx` | depth × slowness heat map (the SPJ-style projection) |
| `components/RunBar.tsx` | run / cancel / progress / result summary |

**Register:** `src/renderer/features/index.ts` → `PLOT_REGISTRY`.

**Charting:** no new library (AGENTS.md:370–376). Use Canvas 2D (`canvas-engine/CurveTrack.ts` is the precedent) — variable density needs `ImageData`, not SVG.

**No TypeScript twin of the STC algorithm.** The `depth-align` feature mirrors its math into TS for live preview; here the backend computes the map in ~10 ms, so a network round-trip is cheaper than a second implementation and removes the divergence risk that the twin pattern is designed to manage.

### Phase 7 — Renderer workflow node registration

**New:** `src/renderer/features/workflow/editor/nodes/acoustic.ts` — two `WorkflowNodeRegistration` objects (shape per `nodes/types.ts`), `scopeHints.autoAttachScope: false` (scope is not the input).

**Edit:**
- `src/renderer/features/workflow/editor/nodes/index.ts` → add to `NODE_REGISTRY`
- `src/renderer/features/workflow/editor/runWorkflow.ts` → add both types to `isBackendRunnableType` (otherwise the node is silently dropped from the spec)
- `src/renderer/features/workflow/editor/connectionValidator.ts` + `types.ts` → new port types

### Phase 8 — Tests & docs

| Test | Covers |
| --- | --- |
| `backend/tests/test_petrophysics_acoustic_stc.py` | kernel reproduces the golden fixtures **bit-exactly** (`np.array_equal`); FIR taps; plan-cache validity; R/T mode agreement; pick gates |
| `backend/tests/test_petrophysics_acoustic_picks.py` | `local_maxima`, `refine`, `_why` gate ordering, `medfilt` NaN handling, `track` direction & Vp/Vs coupling |
| `backend/tests/test_acoustic_store.py` | extraction from a small fixture DLIS; cache invalidation; null convention; depth ordering |
| `backend/tests/test_workflow_acoustic.py` | both nodes register; manifest advertises them; end-to-end run writes the expected curves; port compatibility |
| `backend/tests/test_api_sonic_lab.py` | inspect/extract/map/run/commit routes |
| `src/renderer/features/sonic-lab/SonicLabPlot.test.tsx` | panel renders, config→fetch wiring |
| `src/renderer/features/workflow/editor/nodes/acoustic.test.ts` | registration shape |

**Docs:** update `docs/CODEMAP.md` (new nodes, ports, routes, tables) and regenerate `docs/codemap/api-routes.md` + `docs/TESTS.md` via `npm run docs:generate`.

## 7. Critical constraints to respect

1. **Bit-identity.** The port must reproduce `build_main_stc_RT_fast.py` exactly. `np.add.reduce` accumulation order, float64 accumulation with a float32 cast only at the end, `int16` gather indices, the exact validity-mask semantics (`SEG-1-i0` vs `SEG-2-i0`), and the `1e-12` denominator epsilon must all be preserved. The golden fixtures are the gate.
2. **Frozen-app multiprocessing.** `backend/ClastOS-backend.spec` builds a PyInstaller bundle. `fork` in a frozen process is unsafe — use `spawn`, call `multiprocessing.freeze_support()` in `main_packaged.py`, and pass only chunk bounds to workers (they `mmap` the `.npy` cache).
3. **No new runtime dependencies.** `zarr` is not in `backend/requirements.txt`; the project-folder `.npy` cache replaces it. `dlisio` and `dliswriter` are already there.
4. **Units.** STC output is `us/ft`, which is exactly ClastOS's canonical `sonic_dt` unit (`backend/services/measurement_resolver.py:476`). No conversion needed.
5. **No waveform table.** `curve_data` is `(curve_id, depth)` keyed — waveforms do not fit. They stay in the project-folder cache; only derived depth-indexed floats become curves.
6. **Zustand rules** (AGENTS.md:88–102): selectors always, `useShallow` for multiple values, no components defined inside components.
7. **Plain-English errors.** Every failure path (missing frame, missing channel, wrong array size, no picks) raises a `ValueError` with a message a geologist can act on.

## 8. Risks

| Risk | Mitigation |
| --- | --- |
| 60 s STC run blocks the HTTP request | Async job runner (D4) — the node and the panel both poll |
| Frozen-app `fork` crash | `spawn` context + `multiprocessing.freeze_support()` in `main_packaged.py`; workers receive chunk bounds only |
| 494 MB map cube in the original | Reduce per chunk → 5.6 MB steady state (exact) |
| `dlisio` rescans the file per `curves()` call | Single-pass read; `.npy` cache afterwards |
| Drift between the port and the original | Golden fixtures + `np.array_equal` |
| Vendor `DTCO` leaking into the computation | The original treats vendor curves as truth/comparison only — the port must not use `DTCO` to seed or gate picks. Verify on review. |
| S-mode is a null for monopole data | Ship it as a null with the gap reasons in the summary; the physics gate is the deliverable, not a number |
| `thread_guard` pins numpy to 1 thread | Expected — the process pool is the parallelism. Worker count `min(10, cpu_count()-1)` |
| New port types break edge validation | `backend/workflow/validation.py` and `src/renderer/features/workflow/editor/connectionValidator.ts` must be updated **together**; a test asserts they agree |

## 9. Effort estimate

| Phase | Estimate | Notes |
| --- | --- | --- |
| 0 — golden fixtures | 0.5 d | Requires running the original scripts once |
| 1 — pure STC compute | 3 d | The bulk; bit-identity is the whole job |
| 2 — waveform store | 1 d | |
| 3 — service layer | 2 d | |
| 4 — workflow nodes | 1 d | |
| 5 — API + job runner | 2 d | |
| 6 — Sonic Lab panel | 4 d | Canvas 2D rendering is the bulk |
| 7 — renderer node registration | 0.5 d | |
| 8 — tests + docs | 2 d | |
| **Total** | **~16 working days** | |
