# Scope Node Oracle — Design Spec

**Date:** 2026-04-15
**Status:** Approved by user; ready for implementation planning.
**Scope of this spec:** Frontend + backend redesign of the Scope workflow node to act as an "oracle" for downstream compute nodes. Establishes the stable agent-ready contract so future agent infrastructure (TASK-030) is plug/play.

---

## 1. Problem Statement

The current Scope node ([scope.ts](../../../src/renderer/workflow/nodes/scope.ts), [ScopeQueryEditor.tsx](../../../src/renderer/workflow/components/ScopeQueryEditor.tsx), [useScopeOptions.ts](../../../src/renderer/workflow/components/useScopeOptions.ts)) is a generic "select-everything" widget. It shows the full universe of wells, datasets, and curves and asks the user to narrow down manually. The Vshale node declares `scopeHints.requiredMeasurements: ['gamma_ray']` ([vshale.ts:90-95](../../../src/renderer/workflow/nodes/vshale.ts)) but Scope ignores those hints — there is no machinery that anticipates what a connected downstream node needs.

The design goal: Scope should become an **oracle**. It must answer *"given what the connected node requires, which wells, datasets, zones and curves in this project satisfy that requirement?"* before the user clicks anything. It must present pre-filtered selection options, surface readiness/blocker information in a machine-readable way, and emit a stable contract that both the Vshale node and a future agent tool layer can consume unchanged.

## 2. Oracle Model

Three non-negotiable properties:

1. **Zero user typing.** Every UI affordance is a click (checkbox, radio, chip removal). The axis of matching (measurement vs mnemonic) and the value to match against (`gamma_ray`, `GR`, etc.) come from the connected node's `scopeHints`, not from user input.
2. **Anticipate, don't react.** The moment Scope's output edge is connected to a downstream node, Scope reads that node's hints, queries the project, and presents the annotated result. No "click to filter" step.
3. **Strict axis matching.** If the axis is `measurement` and the value is `gamma_ray`, only curves with `measurement === 'gamma_ray'` qualify (SGR and CGR qualify too, because they share the measurement). If the axis is `mnemonic` and the value is `GR`, only curves with `standard_mnemonic === 'GR'` qualify. No cross-axis expansion, no fuzzy family matching, no canonical mapping table. The downstream node owns the axis decision via its hint.

**Trigger & provenance rule (option 3 from brainstorm):** on edge connect, Scope auto-hydrates the `requirement` from the downstream node's hint and labels it with provenance (e.g. `gamma_ray · measurement · from Vshale`). The user can manually clear the chip; a *"Restore from Vshale"* link reappears. On edge disconnect, the requirement clears. This keeps the oracle's actions visible and reversible — and gives an agent a clean field (`requirement.source`) to reason about who set what.

**Disconnected-state default:** Scope with no downstream edge shows an empty requirements strip with the message *"Connect a node to see what I need."* All panels are blank and the Pass button is disabled by the `NO_REQUIREMENTS_SET` blocker.

## 3. Architecture & State Model

Hybrid query topology (1C from the approach decisions): backend owns the authoritative "satisfies requirement?" decision via SQL; frontend owns interactive cross-filter math on the pre-annotated payload.

### 3.1 Three state layers (per Scope node in Zustand)

- **`requirement`** *(inferred, read-mostly)* — what the connected downstream node declared it needs.
  ```ts
  type Requirement = {
    axis: 'measurement' | 'mnemonic';
    value: string;
    source: 'vshale_hint' | 'manual_override' | null;
  } | null;
  ```
  Populated on edge connect from the downstream node's `scopeHints.requiredMeasurements[0]` (or future `requiredMnemonics[0]`). Cleared on disconnect. User override sets `source: 'manual_override'`.

- **`universe`** *(server-provided, cached)* — the annotated project snapshot returned by the oracle endpoint.
  ```ts
  type Universe = {
    wells: AnnotatedWell[];
    datasets: AnnotatedDataset[];
    curves: AnnotatedCurve[];
    zones: AnnotatedZone[];
    stats: { total_wells, matching_wells, total_datasets, matching_datasets,
             total_curves, matching_curves, total_zones, zones_with_overlap };
    fetched_at: string; // ISO8601
  } | null;
  ```
  Every entity carries `satisfies_requirement: boolean` plus structural links (`well_id`, parent `dataset_id`, etc.). Fetched on `requirement` change, kept in memory, never mutated by the user.

- **`selection`** *(user-owned)* — the user's picks.
  ```ts
  type Selection = {
    well_ids: string[];
    dataset_ids: string[];
    curve_ids: string[];
    interval: {
      mode: 'full_dataset' | 'zones';
      zonation_dataset_id: string | null;
      zone_ids: string[];
    };
  };
  ```
  Defaults seeded by the oracle (*select all satisfying*) on universe arrival, but fully editable afterward.

### 3.2 Data flow

1. Edge connects Scope → Vshale. Reactive effect (`useScopeOracleEffects`) reads Vshale's `scopeHints`, writes to `requirement`, fires oracle fetch.
2. Backend `POST /workflow/scope/oracle` receives `{project_id, requirement}` and returns the annotated universe in one roundtrip. Single SQL path using `idx_curves_measurement` ([tables_catalog.py:222-223](../../../backend/database/tables/tables_catalog.py)); zones computed via depth-overlap join.
3. Frontend stores universe, seeds `selection.*_ids` **once** with all entities where `satisfies_requirement === true`. Seeding is a one-time effect on each new universe; user edits afterward are never overwritten. A fresh universe (triggered by requirement change, not by a routine refetch) reseeds selection because the set of "satisfying entities" may have changed entirely.
4. User interactions mutate only `selection`. Derived selectors (`useScopeOracleSelectors`) compute `visibleWells / visibleDatasets / visibleCurves / visibleZones` by cross-filtering. Pure, memoized.
5. A second derived selector computes `readiness` on every state change.
6. On **Pass to Vshale**, Scope emits the v1 contract (section 6) on its `scope` output port.

### 3.3 Isolation & testability

- Cross-filter logic: pure function `(universe, selection) → visible_sets`. Unit-testable with JSON fixtures.
- Backend oracle: pure function `(project_state, requirement) → annotated_universe`. SQL + service tests.
- Readiness rules: pure function `(requirement, selection, universe) → readiness_block`. One test per code.
- UI layer: consumes derived selectors — if selectors are correct, UI is correct.

## 4. Backend Oracle Endpoint

### 4.1 Route

`POST /workflow/scope/oracle`

### 4.2 Request

```json
{
  "project_id": "uuid",
  "requirement": {
    "axis": "measurement",
    "value": "gamma_ray"
  }
}
```

The endpoint requires a non-null `requirement`. The frontend does not call this endpoint when Scope is disconnected — instead, the client sets `universe = null` and computes the `NO_REQUIREMENTS_SET` blocker locally. If a null `requirement` reaches the endpoint anyway, it returns 422 (see 4.6). This keeps the server's contract simple: one code path, one SQL shape.

### 4.3 Response

```json
{
  "requirement": { "axis": "measurement", "value": "gamma_ray" },
  "fetched_at": "2026-04-15T18:05:00Z",
  "wells": [
    { "well_id": "...", "well_name": "L05-06", "field": "...", "operator": "...",
      "satisfies_requirement": true, "matching_curve_count": 2 }
  ],
  "datasets": [
    { "dataset_id": "...", "dataset_name": "Raw LAS", "dataset_type": "las",
      "well_id": "...", "satisfies_requirement": true, "matching_curve_count": 1 }
  ],
  "curves": [
    { "curve_id": "...", "curve_name": "GR", "standard_mnemonic": "GR",
      "measurement": "gamma_ray", "point_count": 14200,
      "well_id": "...", "dataset_id": "...", "satisfies_requirement": true }
  ],
  "zones": [
    { "zone_id": "...", "zone_name": "Reservoir_A", "top_md": 1820.0, "base_md": 1910.5,
      "zonation_dataset_id": "...", "well_id": "...",
      "satisfies_requirement": true, "overlapping_curve_ids": ["..."] }
  ],
  "stats": {
    "total_wells": 17, "matching_wells": 12,
    "total_datasets": 34, "matching_datasets": 22,
    "total_curves": 512, "matching_curves": 41,
    "total_zones": 86, "zones_with_overlap": 58
  }
}
```

### 4.4 SQL strategy

- **Wells + datasets + curves** — single CTE-based query joining `wells`, `datasets`, `curves`, filtered by `wells.is_active = TRUE`. Axis determines the filter clause:
  - `axis='measurement'` → `curves.measurement = ?` (uses `idx_curves_measurement`).
  - `axis='mnemonic'` → `curves.standard_mnemonic = ?`.
  Rollups (`matching_curve_count`) produced via `COUNT(*) GROUP BY well_id` / `GROUP BY dataset_id` on the same join.
- **Zones** — for each zone, `satisfies_requirement = EXISTS(matching curve in the same well with depth overlap)`. Implementation preference: add denormalized `min_depth_md` / `max_depth_md` columns to the `curves` table, populated at import time, to avoid a per-zone `curve_samples` scan. If profiling in the implementation phase shows the on-the-fly computation is fast enough, skip the denormalization. This is a deferred decision with a clear fallback.
- **`overlapping_curve_ids`** — `GROUP_CONCAT` of matching curve IDs for each zone. Frontend uses this for tooltips / debugging; not load-bearing for readiness.

### 4.5 Service file layout

- `backend/services/scope_oracle.py` — orchestrator, public function `build_universe(conn, project_id, requirement) -> dict`. ≤80 lines.
- `backend/services/scope_oracle_sql.py` — SQL fragments + row mappers. ≤80 lines.
- `backend/api/workflow_scope_oracle.py` — thin FastAPI route (validation + delegation + HTTPException mapping), follows the pattern at [curves.py:17-22](../../../backend/api/curves.py).

### 4.6 Error modes

- Unknown `project_id` → 404.
- `requirement` is null or missing → 422. The endpoint is only meaningful with a concrete requirement; the frontend must not call it otherwise (see 4.2).
- `requirement.axis` not in `{'measurement', 'mnemonic'}` → 422.
- `requirement.value` empty string → 422.
- Internal SQL failure → 500 with detail.

### 4.7 Response size

Typical project (20 wells × 30 curves = 600 curves, ~100 zones) ≈ 30-60 KB JSON. No pagination needed for v1. Performance tuning is a follow-up if projects exceed 100 wells.

### 4.8 Non-goals for this endpoint

- Does not persist anything (pure read).
- Does not accept the user's `selection` as input — cross-filtering is a frontend concern. Keeping selection out of the server contract means an agent asking the oracle gets a project-level truth, not UI-state-biased output.

## 5. Frontend UX — the Oracle Panel

One panel, five zones, zero text input.

### 5.1 Layout

- **(a) Requirement strip** — a single provenance chip `gamma_ray · measurement · from Vshale` with a `×` to clear. Disconnected state shows *"Connect a node to see what I need."* Cleared state shows *"Restore from Vshale"* link.
- **(b) Stats bar** — one line pulled from `universe.stats`: *"12 / 17 wells match · 22 / 34 datasets · 41 curves · 58 / 86 zones have data."*
- **(c) Three cross-filter panels** side-by-side — Wells | Datasets | Curves. Each row: checkbox + label + ✓/✗ badge + secondary metadata.
  - Wells: `☑ L05-06 · ✓ 2 matching curves · field=Volve`
  - Datasets: `☑ Raw LAS · ✓ 1 matching curve · well=L05-06`
  - Curves: `☑ GR · [gamma_ray] · well L05-06 · dataset Raw LAS · 14.2k pts`
  Default view hides rows with `satisfies_requirement === false`. A per-panel *"Show non-matching"* toggle reveals them (greyed + ✗ badge). Default selection = every visible row checked. Picking rows in one panel narrows the other two panels via cross-filter selectors. If the user reveals a ✗ row and checks it, the panel header turns amber and `SELECTION_INCLUDES_NON_MATCHING_*` warning fires.
- **(d) Interval selector** — two radios, one list. Default `Full dataset`. Switching to `Zones` exposes a list grouped by zonation dataset, each zone rendered as `✓ Reservoir_A · 1820.0–1910.5 m · 1 curve overlaps` or `✗ Shale_B · no matching curve overlap`. Same hide/reveal pattern. This is the one decision the oracle refuses to auto-make.
- **(e) Readiness card + action** — green *"Ready for Vshale"* pill; red list of blockers; amber list of warnings. Primary button **Pass to Vshale node**. Disabled only when status is `blocked`.

### 5.2 Component decomposition (each file ≤80 lines)

- `ScopeOraclePanel.tsx` — coordinator.
- `RequirementStrip.tsx` — zone (a).
- `StatsBar.tsx` — zone (b).
- `EntityPanel.tsx` — reusable for zone (c)'s three columns; props `{kind: 'well'|'dataset'|'curve', rows, selected, onToggle}`.
- `IntervalSelector.tsx` — zone (d), with `ZoneList.tsx` child.
- `ReadinessCard.tsx` — zone (e).
- `useScopeOracleSelectors.ts` — derived selectors (memoized, pure).
- `useScopeOracleEffects.ts` — reactive effects: on edge connect/disconnect update `requirement` and refetch `universe`; on universe arrival seed default selection.

All stores consumed via selectors (`useXxxStore((s) => s.field)` or `useShallow`), never bare `useXxxStore()` — ESLint enforces this project-wide.

### 5.3 Deliberately out of v1 UI (YAGNI)

- No search box, no free-text input anywhere.
- No favorites / recent requirements / history.
- No multi-requirement combinator. When a future node declares two requirements, the `requirement` field extends to an array — the design supports it, but v1 UI shows one axis only.
- No "Why these wells?" tooltip; the ✓/✗ badge + `overlapping_curve_ids` are the "why" for v1.

## 6. Agent-Ready JSON Contract (Scope output)

The payload Scope emits on its `scope` output port when the user clicks **Pass to Vshale**. Vshale's backend consumes it today; a future agent tool (TASK-030) returns or constructs exactly this shape. One contract, two consumers.

### 6.1 Top-level shape

```json
{
  "contract_version": "1.0",
  "node": "scope",
  "emitted_at": "2026-04-15T18:05:00Z",

  "requirement": {
    "axis": "measurement",
    "value": "gamma_ray",
    "source": "vshale_hint"
  },

  "selection": {
    "well_ids": ["uuid-L0506", "uuid-L0507"],
    "dataset_ids": ["uuid-rawlas-0506", "uuid-rawlas-0507"],
    "curve_ids": ["uuid-gr-0506", "uuid-gr-0507"],
    "interval": {
      "mode": "full_dataset",
      "zonation_dataset_id": null,
      "zone_ids": []
    }
  },

  "resolved": [
    {
      "well_id": "uuid-L0506",
      "well_name": "L05-06",
      "dataset_id": "uuid-rawlas-0506",
      "dataset_name": "Raw LAS",
      "curve_id": "uuid-gr-0506",
      "curve_name": "GR",
      "standard_mnemonic": "GR",
      "measurement": "gamma_ray",
      "point_count": 14200,
      "depth_range_md": [300.0, 3250.0],
      "zones": []
    }
  ],

  "readiness": {
    "status": "ready",
    "blockers": [],
    "warnings": []
  },

  "summary": "2 wells · 2 datasets · full interval · gamma_ray"
}
```

### 6.2 Field-level design notes

- **`contract_version`** — mandatory semver. Consumers branch on the major version.
- **`requirement`** — same shape as internal layer. Vshale compares `requirement.value` against its own `scopeHints.requiredMeasurements[0]` and rejects on mismatch with a clean error. Mismatch is only possible when `requirement.source === 'manual_override'` (hint-derived requirements match by construction); this guard is cheap defensive insurance, not the common path.
- **`selection`** — IDs only; names live in `resolved`.
- **`resolved`** — denormalized, ready-to-execute list. One row per `(well, dataset, curve)` combination. When `interval.mode === 'zones'`, each resolved row carries a `zones: [{zone_id, zone_name, top_md, base_md}]` restricted to zones with overlap in that well; when `full_dataset`, `zones` is empty and the full curve depth range applies. This is the shape `compute_vshale` ([workflow/nodes/vshale.py:9-20](../../../backend/workflow/nodes/vshale.py)) iterates.
- **`readiness`** — same block rendered in the UI; preserved so agents and logs can see *why* the emission was valid. Always `ready` or `warning` on a real emission (button disabled on `blocked`).
- **`summary`** — one-line human string for logs/tooltips. Never parse it.
- **No `universe_snapshot`** in the output — the oracle's annotated universe is a query-time artifact, not part of the downstream contract. Agents call the oracle endpoint (section 4) when they need it.

### 6.3 Backward-compatibility bridge for v1

Vshale's existing consumer [workflow_scope.py:32-48](../../../backend/services/workflow_scope.py) returns per-well `{well_id, well_name, dataset_id, dataset_name, curve_id, curve_name, standard_mnemonic, quantity_type, intervals}`. The new `resolved[]` shape is a strict superset (same fields plus explicit `measurement` and `depth_range_md`), with the one rename `quantity_type → measurement`. A ~10-line shim in Vshale's backend accepts either key during migration; deleted once frontend emits v1 everywhere.

### 6.4 Agent-tool symmetry (TASK-030 plug/play)

The contract makes future agent wiring trivial:

- `get_scope_output(node_id)` → returns this JSON. Agent inspects `readiness.status` (go/no-go), `requirement` (intent), `resolved[]` (summary).
- `set_scope_selection(node_id, {well_ids, dataset_ids, curve_ids, interval})` → mutates only the `selection` layer. Agent cannot forge `universe` (server-authoritative) or `requirement` (hint-derived). Intentional asymmetry: agents can decide, not lie about project contents.
- `scope_oracle(requirement)` → returns the endpoint's annotated universe from section 4. Agent reasons about availability before committing to a selection.

All three tools wrap existing state and endpoints. No redesign when TASK-030 begins.

### 6.5 Versioning discipline

- Additive field → no version bump (consumers ignore unknown fields).
- Rename / removal / semantic change → major bump (`2.0`). Consumers branch on `contract_version.split('.')[0]`.
- Contract lives in two files kept in sync: `src/renderer/workflow/contracts/scopeV1.ts` (TS type + zod validator) and `backend/workflow/contracts/scope_v1.py` (Pydantic model). A parity test fails CI on drift.

## 7. Readiness Codes Catalog

Stable machine-readable codes, one per condition. Emitted in full on every state change — no short-circuiting. An agent or user sees all reasons at once.

### 7.1 Severity rules

- **`blocker`** — prevents emission; Pass button disabled; `status = 'blocked'`; emission schema-invalid if forced.
- **`warning`** — does not prevent emission; button shows *"(warnings)"* label; `status = 'warning'`.

### 7.2 Blockers

| Code | Trigger | Human message | Agent action hint |
|---|---|---|---|
| `NO_REQUIREMENTS_SET` | `requirement` is null. | *"Connect a node to see what I need, or restore the requirement from Vshale."* | Wire a Scope→node edge or call `set_scope_requirement`. |
| `REQUIREMENT_UNSATISFIABLE_IN_PROJECT` | `universe.stats.matching_curves === 0`. | *"No curves in this project have {value} as {axis}. Import data or edit a curve's measurement."* | Call `list_measurements` / `/curves`; surface to user. |
| `NO_WELLS_SELECTED` | `selection.well_ids.length === 0`. | *"Select at least one well."* | Seed from universe's matching wells. |
| `NO_DATASETS_SELECTED` | `selection.dataset_ids.length === 0`. | *"Select at least one dataset."* | Seed from universe's matching datasets under selected wells. |
| `NO_CURVES_SELECTED` | `selection.curve_ids.length === 0`. | *"Select at least one curve."* | Seed from universe's matching curves. |
| `SELECTED_WELLS_LACK_REQUIREMENT` | All selected well IDs have `satisfies_requirement === false`. | *"None of the selected wells contain {value}. Pick wells with a ✓ badge."* | Filter to matching wells. |
| `SELECTED_DATASETS_LACK_REQUIREMENT` | All selected dataset IDs have `satisfies_requirement === false`. | *"None of the selected datasets contain {value}."* | Filter to matching datasets. |
| `SELECTED_CURVES_LACK_REQUIREMENT` | All selected curve IDs have `satisfies_requirement === false`. | *"None of the selected curves match {value}."* | Filter to matching curves. |
| `ZONES_REQUESTED_BUT_NO_ZONATION_DATASET` | `interval.mode === 'zones'` and `zonation_dataset_id === null`. | *"Pick a zonation dataset or switch to full interval."* | Set mode to `full_dataset` or pick a zonation dataset. |
| `ZONES_REQUESTED_BUT_NONE_SELECTED` | Zones mode, zonation dataset set, `zone_ids.length === 0`. | *"Select at least one zone."* | Seed from matching zones. |
| `ALL_SELECTED_ZONES_LACK_REQUIREMENT` | All selected zone IDs have `satisfies_requirement === false`. | *"No selected zones have {value} data. Pick zones with a ✓ badge."* | Filter to matching zones. |
| `CONTRACT_VERSION_MISMATCH` | Defensive: output fails v1 schema validation. | *"Internal error: scope output schema invalid. Report this."* | Re-fetch + re-emit; escalate if recurs. |

### 7.3 Warnings

| Code | Trigger | Human message | Agent action hint |
|---|---|---|---|
| `INTERVAL_DEFAULTED_TO_FULL_DATASET` | User never touched the interval selector. Cleared once user explicitly confirms (clicks radio or switches to zones). | *"Interval defaulted to full dataset — confirm or switch to zones."* | Ask user or proceed if default acceptable. |
| `SELECTION_INCLUDES_NON_MATCHING_WELLS` | Some (not all) selected wells have `satisfies_requirement === false`. | *"{N} selected well(s) don't contain {value} — they'll be skipped."* | Inform / optional auto-filter. |
| `SELECTION_INCLUDES_NON_MATCHING_DATASETS` | Same pattern, datasets. | *"{N} selected dataset(s) don't contain {value} — they'll be skipped."* | Same. |
| `SELECTION_INCLUDES_NON_MATCHING_CURVES` | Same pattern, curves. | *"{N} selected curve(s) don't match {value} — they'll be skipped."* | Same. |
| `SELECTION_INCLUDES_NON_MATCHING_ZONES` | Same pattern, zones (zones mode). | *"{N} selected zone(s) lack {value} data — they'll be skipped."* | Same. |
| `MEASUREMENT_SOURCE_INFERRED` | ≥1 resolved curve has `measurement_source !== 'user'`. Emitted once per emission, not per curve. | *"{N} curve(s) use inferred {value} — consider reviewing in curve properties."* | Low-priority nudge. |
| `UNIVERSE_STALE` | `fetched_at` > 10 minutes old. Reserved for session-resume flows. | *"Project may have changed since the oracle last ran. Refresh to re-check."* | Re-invoke `scope_oracle`. |

### 7.4 Catalog location & extensibility

- Canonical definitions: `src/renderer/workflow/contracts/readinessCodes.ts` + `backend/workflow/contracts/readiness_codes.py`. Both export `{code, severity, messageTemplate, agentHint}` per entry.
- TS union type derived from the const for compile-time safety.
- A parity test (`test_readiness_codes_parity.py`) loads both catalogs and fails CI on drift.

**Extensibility rules:**

- Adding a new code → additive; no version bump. Must ship with catalog entry + test case.
- Renaming a code → forbidden without major bump. Consumers branch on the code string.
- Changing a code's severity → requires major bump (alters downstream behavior).
- Message templates may change freely — human-facing, never parsed.

## 8. Testing Strategy

### 8.1 Backend (pytest)

- `test_scope_oracle_service.py` — `build_universe` tests across fixtures: empty project, single well with GR, multi-well mixed mnemonics/measurements, project with zones, project where GR mnemonic exists but measurement is null. Invariant: `stats.matching_curves === count(curves where satisfies_requirement)` (same for wells, datasets, zones).
- `test_scope_oracle_endpoint.py` — FastAPI route tests. 200 with well-formed payload; 404 on unknown project; 422 on bad axis / empty value; 500 wrapped never bubbles.
- `test_workflow_scope_compat.py` — existing Vshale consumer accepts new `resolved[]` shape plus bridge shim.
- `test_readiness_codes_parity.py` — TS and Python catalogs identical on `{code, severity}` set.
- Extension of `test_workflow_runner_vshale.py` — build oracle payload → construct v1 Scope output → feed to `compute_vshale` → assert a real result curve.

### 8.2 Frontend (Vitest + React Testing Library)

- `scopeOracleSelectors.test.ts` — pure selectors. Fake universe + selection → assert each visible set row by row. No React, no Zustand.
- `readinessRules.test.ts` — one test per readiness code. Each crafts the minimal triple that triggers exactly that code and asserts no other codes fire.
- `ScopeOraclePanel.test.tsx` — full panel render. Covers: auto-hydrate on connect (mock edge connect), cross-filter click behavior, badge rendering, blocker vs warning visual states, Pass button enablement, emission shape on click.
- `scopeContract.test.ts` — zod validator runs against crafted emission payloads; asserts schema compliance and rejection of malformed inputs.

### 8.3 Out of test scope

- PIXI canvas rendering of the node card (React Flow concern).
- Agent tool layer (TASK-030, not this spec).
- Performance benchmarks — deferred to follow-up once >100-well projects emerge.

## 9. File-Level Change List

### 9.1 Created

**Backend:**
- `backend/workflow/contracts/__init__.py`
- `backend/workflow/contracts/scope_v1.py`
- `backend/workflow/contracts/readiness_codes.py`
- `backend/services/scope_oracle.py`
- `backend/services/scope_oracle_sql.py`
- `backend/api/workflow_scope_oracle.py`
- `backend/tests/test_scope_oracle_service.py`
- `backend/tests/test_scope_oracle_endpoint.py`
- `backend/tests/test_workflow_scope_compat.py`
- `backend/tests/test_readiness_codes_parity.py`

**Frontend:**
- `src/renderer/workflow/contracts/scopeV1.ts`
- `src/renderer/workflow/contracts/readinessCodes.ts`
- `src/renderer/workflow/components/ScopeOraclePanel.tsx`
- `src/renderer/workflow/components/RequirementStrip.tsx`
- `src/renderer/workflow/components/StatsBar.tsx`
- `src/renderer/workflow/components/EntityPanel.tsx`
- `src/renderer/workflow/components/IntervalSelector.tsx`
- `src/renderer/workflow/components/ZoneList.tsx`
- `src/renderer/workflow/components/ReadinessCard.tsx`
- `src/renderer/workflow/components/useScopeOracleSelectors.ts`
- `src/renderer/workflow/components/useScopeOracleEffects.ts`
- `src/renderer/workflow/components/__tests__/scopeOracleSelectors.test.ts`
- `src/renderer/workflow/components/__tests__/readinessRules.test.ts`
- `src/renderer/workflow/components/__tests__/ScopeOraclePanel.test.tsx`
- `src/renderer/workflow/components/__tests__/scopeContract.test.ts`

### 9.2 Modified

- [src/renderer/workflow/nodes/scope.ts](../../../src/renderer/workflow/nodes/scope.ts) — node registration wires three-layer state; editor points at `ScopeOraclePanel`.
- [src/renderer/workflow/components/scopeQueryTypes.ts](../../../src/renderer/workflow/components/scopeQueryTypes.ts) — replaced with `{requirement, selection, universe}` shape; re-exports kept as a shim during migration.
- [src/renderer/workflow/components/ScopeQueryEditor.tsx](../../../src/renderer/workflow/components/ScopeQueryEditor.tsx) — reduced to a one-line re-export of `ScopeOraclePanel` (or deleted if no importer remains; confirmed via grep during plan execution).
- [backend/services/workflow_scope.py](../../../backend/services/workflow_scope.py) — rename `quantity_type → measurement` in output payload; Vshale bridge shim.
- [src/renderer/workflow/nodes/vshale.ts](../../../src/renderer/workflow/nodes/vshale.ts) — no contract change; confirm `scopeHints.requiredMeasurements[0]` is authoritative oracle input; surface hint in node tooltip.
- Backend router registration file (FastAPI `main.py` equivalent) — register new `workflow_scope_oracle` router.

### 9.3 Deleted

- [src/renderer/workflow/components/useScopeOptions.ts](../../../src/renderer/workflow/components/useScopeOptions.ts) — logic subsumed by `useScopeOracleSelectors.ts` (server-annotated data > client-side matching).
- [src/renderer/workflow/components/scopeOptionMatchers.ts](../../../src/renderer/workflow/components/scopeOptionMatchers.ts) — matcher logic now backend-authoritative.

### 9.4 Discipline

- All new files ≤80 lines per AGENTS.md.
- Zustand: every store consumed via selector or `useShallow`; no bare `useXxxStore()` (ESLint enforces).

## 10. Out of Scope

Deliberately deferred:

- **Agent tool endpoints** (`/agent/tools/scope_oracle`, `get_scope_output`, `set_scope_selection`) — built in TASK-030 against the v1 contract. The contract is the handshake.
- **Multi-requirement nodes** — e.g. a crossplot needing both RHOB and NPHI. `requirement` is a single object in v1; an array shape is a v2 concern, designed-for but not built.
- **Measurement vocabulary editing UX** — oracle uses whatever's in the DB today via the existing `PATCH /curves/{id}/measurement` flow ([curves.py:127-134](../../../backend/api/curves.py)). Vocabulary management is separate.
- **Performance tuning for >100-well projects** — skeleton loader on the Scope panel handles latency UX; profile-then-optimize later.
- **"Why these wells?" diagnostic tooltip** — the ✓/✗ badge + `overlapping_curve_ids` suffice for v1.

## 11. Open Implementation-Phase Decisions

Flagged for the plan, not the spec:

1. **Zone depth overlap source** — prefer adding denormalized `min_depth_md`/`max_depth_md` columns to `curves` at import time for O(1) zone overlap checks. Fallback: compute from `curve_samples` on the fly. Decision made during plan execution based on profiling.
2. **ScopeQueryEditor deletion vs shim** — if grep finds no other importers, delete outright; otherwise keep a one-line re-export.
3. **Router registration file path** — locate during plan kickoff (FastAPI entry point); register there.
