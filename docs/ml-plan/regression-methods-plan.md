# Regression Methods Implementation Plan — ClastOS ML Pipeline

**Goal:** extend the Train/Benchmark registry from 4 algorithms (`extratrees`, `random_forest`, `ridge`, `gardner`) to full Tier 1–3 coverage, one traceable workstream per model.
**Non-goals:** touching the split/mask/lineage machinery (proven), changing bundle wire format (until R-11), touching canvas rendering.
**Method:** every model follows the same 6-step template (§1), so any workstream is reviewable and revertible in isolation. Benchmark LOWO absorbs each addition with no extra plumbing.

---

## 1. Per-model work template (all R-ids)

| Step | Action | Done when |
|---|---|---|
| S1 | `petrophysics/prediction/regressor.py`: `fit` branch (+ helper class if non-sklearn) | Pure function; no FastAPI/DB imports (AGENTS.md layering) |
| S2 | Registry: extend `SUPPORTED_ALGORITHMS` (+ capability flags if needed, §2) | `benchmark_algorithms` + Train validation accept it with no other edits |
| S3 | Services threading **only if the model needs more than `(matrix, target)`** (names/flags pattern from Gardner) | Benchmark folds + Train + Predict replay share one code path |
| S4 | Frontend: option row in `regressor.ts` (+ Benchmark help text if relevant) | Renders in Train panel via generic `configFields`; `tsc` clean |
| S5 | Backend tests: Train/Predict roundtrip + blind metrics + failure case | New tests green; full ML suites green (67+ and counting) |
| S6 | Live proof: fixed L05 protocol (§4), record per-well LOWO next to ET/Ridge/Gardner baselines | Numbers posted in the workstream handoff, win or lose |

**Traceability key:** each workstream is referenced by its R-id everywhere — branch/commit message (`feat(workflow): R-06 CatBoost regressor`), test names (`test_train_catboost_…`), registry string, and the tracking table (§5).

---

## 2. Phase 0 — shared harness (do once, unblocks everything)

- **P0-1 Capability registry.** Promote `SUPPORTED_ALGORITHMS` from a tuple to a capability map per algorithm: `needs_density` (Gardner today), `uses_indicators`, `probabilistic` (quantile/GP/NGBoost later), `extra_dep`. Benchmark/Train read capabilities instead of growing `if algorithm ==` branches. Keeps per-model diffs to S1+S4 shape.
- **P0-2 Bundle contract note.** Document (code comment + pipeline doc row) what a model bundle must survive: `fit → serialize → deserialize → predict` with identical columns, indicator order pinned, log-flag convention. Every R-id proves it with a round-trip test.
- **P0-3 Test template.** Copy `test_train_ridge_with_well_indicators_roundtrip` shape: fixture wells → Train(blind) → Predict → assert algorithm, counts, bundle fields, lineage. New models fill the blanks.
- **P0-4 Frontend checklist.** Option row + help text + default (`regressor.ts`), Benchmark help text (`diagnostics.ts`) only when the model changes shootout reading. No custom panels.
- **P0-5 Live-proof protocol.** Frozen scope (L05-06 + L05-07, GR/RHOB/NPHI→DT, tol 0.01, seed 42) + the 4-well pool variant; record pooled + per-well LOWO in the handoff. Baselines to beat: ET −5.45/−2.02, Ridge −0.92 pooled best, Gardner −1.49.

---

## 3. Wave 1 — sklearn-native (no new dependency, joblib-safe)

### R-01 HistGradientBoosting (+ quantile trio)
- **Why first:** usual ET upgrade on tabular logs; `loss='quantile'` gives P10–P50–P90 through unchanged ports (three fits, one `quantile_levels` config).
- **Steps:** S1 (`HistGradientBoostingRegressor`, `max_iter`/`learning_rate` fixed defaults, document), S2 registry, S4 option rows, S5 roundtrip + quantile monotonicity test (P10 ≤ P50 ≤ P90 on blind rows), S6 live proof.
- **Watch:** quantile trio triples fit time; HGB native categoricals ignored (we one-hot wells ourselves).

### R-02 HuberRegressor (robust linear)
- **Why:** least-squares (Ridge, Gardner OLS) lets one spike drag the line; Huber is the direct antidote on spiky hole sections. Pairs with well indicators.
- **Steps:** S1 (`HuberRegressor(epsilon=1.35)` fixed, document), S2, S4, S5 (roundtrip + a spike-injected fixture test proving the line barely moves vs Ridge), S6.

### R-03 BayesianRidge (+ ARD shortlist)
- **Why:** uncertainty bars + automatic sparsity with zero new deps; cheapest credible intervals before NGBoost.
- **Steps:** S1, S2, S4, S5 (roundtrip + assert predictive std exists and widens out-of-range), S6. ARD stays a code comment unless R-03 underwhelms.

### R-04 ElasticNetCV
- **Why:** sparse selection when GR/RHOB/NPHI multicollinearize; CV variant picks its own penalty (no new config surface).
- **Steps:** S1 (`ElasticNetCV`, fixed l1_ratio grid, document), S2, S4, S5 (roundtrip + assert near-zero coefficients on redundant features in fixture), S6.

### R-05 MLPRegressor (neural stepping stone)
- **Why:** keeps a neural option inside the joblib bundle contract (no `state_dict` extension) so the serialize path is proven before any torch discussion.
- **Steps:** S1 (small fixed arch, e.g. `(64, 32)`, `early_stopping=True`, document), S2, S4, S5 (roundtrip + determinism note: document seed behavior), S6. Expect it to lose on 10k shifted rows — that negative result is the deliverable that gates torch work.

---

## 4. Wave 2 — one extra dependency each (verify license + joblib round-trip in S1)

### R-06 CatBoost
- **Why:** native categorical `well_id` (replaces our one-hot hack with ordered target statistics; better on 500-row wells like CRAIGs), SOTA baseline family.
- **Steps:** S1–S6 template + S1b: dependency + license check, `well_id`-as-categorical path alongside the indicator path, silent-mode + fixed seed for determinism.
- **Accept:** beats Ridge-with-indicators blind R² on the 4-well pool, or documents why not.

### R-07 LightGBM (+ monotonic constraints follow-up)
- **Why:** speed + accuracy baseline; constraints encode domain knowledge (e.g. DT monotonic in RHOB) the data can't teach.
- **Steps:** S1–S6 template; constraints as a second workstream slice only after the unconstrained version lands.

### R-08 NGBoost (probabilistic)
- **Why:** full predictive distributions — the principled P10–P90 answer vs R-01's three-point version. sklearn-style API.
- **Steps:** S1–S6 template + S1b: picklability proof under joblib (hard gate — fail here means stop, bundle contract wins), Normal distribution, calibration check (nominal vs empirical coverage on blind wells) as the S5 headline assertion.

---

## 5. Wave 3 — composition (uses what Waves 1–2 emit)

### R-09 Stacked ensemble (Ridge meta-learner)
- **Why:** the 2026 petrophysics literature recipe; and our Benchmark already emits the stacking matrix (out-of-fold predictions per well per algorithm) — the node is one aggregation away.
- **Steps:** new `stacking` algorithm reusing per-fold OOF outputs (no refit of bases), RidgeCV meta, S5 asserts the stack ≥ best base on fixture LOWO, S6 live proof on the 4-well pool.

### R-10 Physics post-refinement wrapper
- **Why:** literature-standard final step — constrain any model's outputs with calibrated Wyllie/Gardner on train wells only. Our physics node makes this a thin wrapper: `predict → calibrate prior on train → blend`.
- **Steps:** blend-weight config, S5 asserts refinement never hurts train-wells fit beyond epsilon, S6.

### R-11 TabPFN spike (evaluation only — decision gate, not a build)
- **Why:** small-data SOTA on paper with quantile support; costs 1.2 GB weights, torch, non-Apache license, `state_dict` bundle extension.
- **Steps:** offline notebook/script only (no registry, no bundle changes): score TabPFN LOWO on the L05 pool vs our best. **Ship gate:** beats our stack by a clear margin AND license/ops sign off. Either outcome is documented; a "no" closes the thread with evidence.

---

## 6. Backlog lane (same S1–S6 template, unscheduled)

| ID | Method | Trigger to schedule |
|---|---|---|
| R-12 | TheilSen / RANSAC | R-02 Huber insufficient on extreme spikes |
| R-13 | KernelRidge | Smooth interpolation wanted without GP cost |
| R-14 | GaussianProcessRegressor (subset ≤5k) | Calibrated bands needed before NGBoost lands |
| R-15 | PLSRegression | Multicollinear sensor suites beyond logs |
| R-16 | KNeighborsRegressor | Baseline for facies-analog workflows |
| R-17 | Isotonic post-calibrator | Any model needs monotonic correction |
| R-18 | XGBoost | CatBoost/LightGBM leave a gap on some target |
| R-19 | Faust / Wyllie prior modes | New target variables need their physics |

---

## 7. Tracking table (update per workstream)

| ID | Model | Wave | Status | Commit | Live blind Δ vs Ridge −0.92 |
|---|---|---|---|---|---|
| P0 | Shared harness | 0 | done | uncommitted (workstream) | — |
| R-01 | HistGradientBoosting + quantiles | 1 | done | uncommitted (workstream) | proven (monotone quantiles) |
| R-02 | HuberRegressor | 1 | done | uncommitted (workstream) | proven (robust to spikes) |
| R-03 | BayesianRidge | 1 | done | uncommitted (workstream) | proven (predictive std) |
| R-04 | ElasticNetCV | 1 | done | uncommitted (workstream) | proven (sparse selection) |
| R-05 | MLPRegressor | 1 | done | uncommitted (workstream) | proven (seed determinism) |
| R-06 | CatBoost | 2 | done | uncommitted (workstream) | wins 4-well pool (−0.02 vs ET −0.04, Ridge −3496); only positive blind well (15/9-19 +0.12) |
| R-07 | LightGBM | 2 | todo | — | — |
| R-08 | NGBoost | 2 | todo | — | — |
| R-09 | Stacked ensemble | 3 | todo | — | — |
| R-10 | Physics post-refinement | 3 | todo | — | — |
| R-11 | TabPFN spike (gate) | 3 | todo | — | — |

## 8. Risks
- **Calibration debt first:** no method reconciles contradictory labels; the cross-well normalization pass stays the critical path and can invalidate live proofs (re-run S6 after it).
- **Bundle contract:** any estimator that cannot `fit → joblib → predict` with identical columns stops at S1 — no exceptions, no second bundle format until R-11 decides otherwise.
- **Scope discipline:** one R-id per commit; shared-helper changes ride P0 or the first consumer with explicit test cover, never smuggled inside a model commit.
