# Scope Oracle Smart Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix 9 correctness and UX gaps in the Scope Oracle node so the contract it emits to VShale is accurate and the UI filters intelligently.

**Architecture:** Changes span backend SQL (depth ranges + dataset names), the TS contract types, the `onPass` builder, a new reconcile helper, and the readiness/effects logic. Tasks are ordered so type changes land first (Tasks 1–2), then logic that depends on them (Tasks 3–6), then pure UX polish (Tasks 7–9).

**Tech Stack:** Python/DuckDB (backend), TypeScript/React (frontend), pytest, no new deps.

---

## File Map

| File | Changes |
|------|---------|
| `backend/services/scope_oracle_sql.py` | Add `depth_from`, `depth_to` cols to annotated-entities SQL; add `zd.name` to annotated-zones SQL |
| `backend/services/scope_oracle.py` | Thread new fields through `curves` and `zones` dicts |
| `backend/tests/test_scope_oracle_service.py` | Extend assertions to cover `depth_from`/`depth_to` and `zonation_dataset_name` |
| `src/renderer/workflow/contracts/scopeV1.ts` | Add `depth_min_md`, `depth_max_md` to `AnnotatedCurve`; add `zonation_dataset_name` to `AnnotatedZone` |
| `src/renderer/workflow/components/ScopeOraclePanel.tsx` | Fix `onPass`: real depth ranges, real zones, filter by well+dataset; add reconcile calls; remove stale effect deps |
| `src/renderer/workflow/components/useScopeOracleSelectors.ts` | Remove always-on full_dataset warning |
| `src/renderer/workflow/components/useScopeOracleEffects.ts` | Handle multiple downstream edges (collect all hints, deduplicate) |
| `src/renderer/workflow/components/IntervalSelector.tsx` | Show `zonation_dataset_name` in dropdown; warn when zones mode has no datasets |

---

## Task 1: Add depth range and dataset name to oracle SQL + Python

**Files:**
- Modify: `backend/services/scope_oracle_sql.py`
- Modify: `backend/services/scope_oracle.py`
- Modify: `backend/tests/test_scope_oracle_service.py`

- [ ] **Step 1: Write failing tests**

Add to `backend/tests/test_scope_oracle_service.py` (append after existing tests):

```python
def test_curves_have_depth_range(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    c1 = next(c for c in result["curves"] if c["curve_id"] == "c1")
    assert c1["depth_min_md"] == 100.0
    assert c1["depth_max_md"] == 200.0


def test_zones_have_dataset_name(conn):
    _seed_wells(conn)
    _seed_datasets(conn)
    _seed_curves(conn)
    _seed_zones(conn)

    result = build_universe(conn, "test", {"axis": "measurement", "value": "gamma_ray"})
    z = result["zones"][0]
    assert z["zonation_dataset_name"] == "Zonation1"
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd /Users/evaristo_ariza/ClastOS/backend
python -m pytest tests/test_scope_oracle_service.py::test_curves_have_depth_range tests/test_scope_oracle_service.py::test_zones_have_dataset_name -v
```

Expected: `FAILED — KeyError: 'depth_min_md'` and `KeyError: 'zonation_dataset_name'`

- [ ] **Step 3: Update `scope_oracle_sql.py`**

Replace the entire file with:

```python
from typing import Dict, List, Any

def get_annotated_entities_sql(axis: str) -> str:
    filter_col = "measurement" if axis == "measurement" else "curve_name"
    return f"""
    WITH matching_curves AS (
        SELECT 
            c.curve_id,
            c.curve_name,
            c.curve_name as standard_mnemonic,
            c.measurement,
            c.point_count,
            c.depth_from,
            c.depth_to,
            c.well_id,
            c.dataset_id,
            CASE WHEN c.{filter_col} = ? THEN TRUE ELSE FALSE END as satisfies_requirement
        FROM curves c
        JOIN datasets d ON c.dataset_id = d.dataset_id
        JOIN wells w ON d.well_id = w.well_id
        WHERE w.is_active = TRUE
    ),
    well_stats AS (
        SELECT 
            well_id,
            COUNT(*) FILTER (WHERE satisfies_requirement) as matching_curve_count,
            BOOL_OR(satisfies_requirement) as satisfies_requirement
        FROM matching_curves
        GROUP BY well_id
    ),
    dataset_stats AS (
        SELECT 
            dataset_id,
            COUNT(*) FILTER (WHERE satisfies_requirement) as matching_curve_count,
            BOOL_OR(satisfies_requirement) as satisfies_requirement
        FROM matching_curves
        GROUP BY dataset_id
    )
    SELECT 
        w.well_id, w.well_name, w.field, w.operator,
        COALESCE(ws.satisfies_requirement, FALSE) as well_satisfies,
        COALESCE(ws.matching_curve_count, 0) as well_matching_count,
        d.dataset_id, d.dataset_name, d.dataset_type,
        COALESCE(ds.satisfies_requirement, FALSE) as dataset_satisfies,
        COALESCE(ds.matching_curve_count, 0) as dataset_matching_count,
        mc.curve_id, mc.curve_name, mc.standard_mnemonic, mc.measurement, mc.point_count,
        COALESCE(mc.depth_from, 0.0) as depth_from,
        COALESCE(mc.depth_to, 0.0) as depth_to,
        COALESCE(mc.satisfies_requirement, FALSE) as curve_satisfies
    FROM wells w
    LEFT JOIN datasets d ON w.well_id = d.well_id
    LEFT JOIN matching_curves mc ON d.dataset_id = mc.dataset_id
    LEFT JOIN well_stats ws ON w.well_id = ws.well_id
    LEFT JOIN dataset_stats ds ON d.dataset_id = ds.dataset_id
    WHERE w.is_active = TRUE
    """

def get_annotated_zones_sql(axis: str) -> str:
    filter_col = "measurement" if axis == "measurement" else "curve_name"
    return f"""
    SELECT 
        zs.id as zone_id, zs.zone_name, zs.top_md, zs.base_md,
        zs.dataset_id as zonation_dataset_id, zd.name as zonation_dataset_name, zd.well_id,
        EXISTS (
            SELECT 1 FROM curves c
            WHERE c.well_id = zd.well_id
            AND c.{filter_col} = ?
            AND NOT (c.depth_to < zs.top_md OR c.depth_from > zs.base_md)
        ) as satisfies_requirement,
        (
            SELECT GROUP_CONCAT(c.curve_id) FROM curves c
            WHERE c.well_id = zd.well_id
            AND c.{filter_col} = ?
            AND NOT (c.depth_to < zs.top_md OR c.depth_from > zs.base_md)
        ) as overlapping_curve_ids
    FROM zone_slots zs
    JOIN zone_datasets zd ON zs.dataset_id = zd.id
    WHERE zs.zone_name IS NOT NULL AND TRIM(zs.zone_name) <> ''
    """
```

- [ ] **Step 4: Update `scope_oracle.py` to thread the new columns**

Replace the entire file with:

```python
from datetime import datetime
from typing import Dict, List, Any
from .scope_oracle_sql import get_annotated_entities_sql, get_annotated_zones_sql

def build_universe(conn, project_id: str, requirement: Dict[str, str]) -> Dict[str, Any]:
    axis = requirement["axis"]
    value = requirement["value"]
    
    # 1. Fetch annotated wells, datasets, and curves
    rows = conn.execute(get_annotated_entities_sql(axis), [value]).fetchall()
    
    wells_map = {}
    datasets_map = {}
    curves = []
    
    for r in rows:
        well_id = r[0]
        if well_id not in wells_map:
            wells_map[well_id] = {
                "well_id": well_id, "well_name": r[1], "field": r[2], "operator": r[3],
                "satisfies_requirement": bool(r[4]), "matching_curve_count": r[5]
            }
        
        dataset_id = r[6]
        if dataset_id and dataset_id not in datasets_map:
            datasets_map[dataset_id] = {
                "dataset_id": dataset_id, "dataset_name": r[7], "dataset_type": r[8],
                "well_id": well_id, "satisfies_requirement": bool(r[9]), "matching_curve_count": r[10]
            }
            
        curve_id = r[11]
        if curve_id:
            curves.append({
                "curve_id": curve_id, "curve_name": r[12], "standard_mnemonic": r[13],
                "measurement": r[14], "point_count": r[15],
                "depth_min_md": float(r[16]), "depth_max_md": float(r[17]),
                "well_id": well_id,
                "dataset_id": dataset_id, "satisfies_requirement": bool(r[18])
            })

    # 2. Fetch annotated zones
    zone_rows = conn.execute(get_annotated_zones_sql(axis), [value, value]).fetchall()
    zones = []
    for zr in zone_rows:
        zones.append({
            "zone_id": zr[0], "zone_name": zr[1], "top_md": zr[2], "base_md": zr[3],
            "zonation_dataset_id": zr[4], "zonation_dataset_name": zr[5], "well_id": zr[6],
            "satisfies_requirement": bool(zr[7]),
            "overlapping_curve_ids": zr[8].split(",") if zr[8] else []
        })

    # 3. Aggregated stats
    stats = {
        "total_wells": len(wells_map),
        "matching_wells": sum(1 for w in wells_map.values() if w["satisfies_requirement"]),
        "total_datasets": len(datasets_map),
        "matching_datasets": sum(1 for d in datasets_map.values() if d["satisfies_requirement"]),
        "total_curves": len(curves),
        "matching_curves": sum(1 for c in curves if c["satisfies_requirement"]),
        "total_zones": len(zones),
        "zones_with_overlap": sum(1 for z in zones if z["satisfies_requirement"])
    }

    return {
        "requirement": requirement,
        "fetched_at": datetime.utcnow().isoformat() + "Z",
        "wells": list(wells_map.values()),
        "datasets": list(datasets_map.values()),
        "curves": curves,
        "zones": zones,
        "stats": stats
    }
```

- [ ] **Step 5: Run tests — all should pass**

```bash
cd /Users/evaristo_ariza/ClastOS/backend
python -m pytest tests/test_scope_oracle_service.py -v
```

Expected: All existing + 2 new tests PASS.

- [ ] **Step 6: Commit**

```bash
cd /Users/evaristo_ariza/ClastOS
git add backend/services/scope_oracle_sql.py backend/services/scope_oracle.py backend/tests/test_scope_oracle_service.py
git commit -m "feat(scope): add depth range and zonation dataset name to oracle universe"
```

---

## Task 2: Update TS contract types

**Files:**
- Modify: `src/renderer/workflow/contracts/scopeV1.ts`

- [ ] **Step 1: Add fields to `AnnotatedCurve` and `AnnotatedZone`**

In `src/renderer/workflow/contracts/scopeV1.ts`, replace:

```typescript
export interface AnnotatedCurve {
  curve_id: string;
  curve_name: string;
  standard_mnemonic: string;
  measurement: string;
  point_count: number;
  well_id: string;
  dataset_id: string;
  satisfies_requirement: boolean;
}
```

with:

```typescript
export interface AnnotatedCurve {
  curve_id: string;
  curve_name: string;
  standard_mnemonic: string;
  measurement: string;
  point_count: number;
  depth_min_md: number;
  depth_max_md: number;
  well_id: string;
  dataset_id: string;
  satisfies_requirement: boolean;
}
```

Then replace:

```typescript
export interface AnnotatedZone {
  zone_id: string;
  zone_name: string;
  top_md: number;
  base_md: number;
  zonation_dataset_id: string;
  well_id: string;
  satisfies_requirement: boolean;
  overlapping_curve_ids: string[];
}
```

with:

```typescript
export interface AnnotatedZone {
  zone_id: string;
  zone_name: string;
  top_md: number;
  base_md: number;
  zonation_dataset_id: string;
  zonation_dataset_name: string;
  well_id: string;
  satisfies_requirement: boolean;
  overlapping_curve_ids: string[];
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/evaristo_ariza/ClastOS
npx tsc --noEmit 2>&1 | head -40
```

Expected: No new errors related to `AnnotatedCurve` or `AnnotatedZone`.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/workflow/contracts/scopeV1.ts
git commit -m "feat(scope): add depth_min_md/depth_max_md to AnnotatedCurve, zonation_dataset_name to AnnotatedZone"
```

---

## Task 3: Fix `onPass` — real depth ranges, real zones, proper well+dataset filter

**Files:**
- Modify: `src/renderer/workflow/components/ScopeOraclePanel.tsx`

The `onPass` function currently has three bugs:
- `depth_range_md` is hardcoded `[0, 1000]` (use actual curve depth from oracle)
- `zones: []` is hardcoded (should be the selected zones for that curve's well when in zones mode)
- resolved rows include curves whose parent well or dataset was deselected

- [ ] **Step 1: Replace the `onPass` function**

In `ScopeOraclePanel.tsx`, replace the entire `onPass` function (lines 103-140):

```typescript
const onPass = async () => {
  setIsPassing(true);
  try {
    if (!universe) return;

    // Build a fast lookup for selected zones per well
    const selectedZonesPerWell: Record<string, typeof universe.zones> = {};
    if (selection.interval.mode === 'zones' && selection.interval.zone_ids.length > 0) {
      for (const zone of universe.zones) {
        if (selection.interval.zone_ids.includes(zone.zone_id)) {
          if (!selectedZonesPerWell[zone.well_id]) selectedZonesPerWell[zone.well_id] = [];
          selectedZonesPerWell[zone.well_id].push(zone);
        }
      }
    }

    const resolved = universe.curves
      .filter(c =>
        selection.curve_ids.includes(c.curve_id) &&
        selection.well_ids.includes(c.well_id) &&
        selection.dataset_ids.includes(c.dataset_id)
      )
      .map(c => {
        const well = universe.wells.find(w => w.well_id === c.well_id);
        const ds = universe.datasets.find(d => d.dataset_id === c.dataset_id);
        const zones = (selectedZonesPerWell[c.well_id] || []).map(z => ({
          zone_id: z.zone_id,
          zone_name: z.zone_name,
          top_md: z.top_md,
          base_md: z.base_md,
        }));
        return {
          well_id: c.well_id,
          well_name: well?.well_name || '',
          dataset_id: c.dataset_id,
          dataset_name: ds?.dataset_name || '',
          curve_id: c.curve_id,
          curve_name: c.curve_name,
          measurement: c.measurement,
          point_count: c.point_count,
          depth_range_md: [c.depth_min_md, c.depth_max_md] as [number, number],
          zones,
        };
      });

    const contract = {
      contract_version: '1.0',
      node: 'scope',
      emitted_at: new Date().toISOString(),
      requirement,
      selection,
      resolved,
      readiness,
      summary: `${selection.well_ids.length} wells · ${selection.curve_ids.length} curves · ${
        selection.interval.mode === 'zones'
          ? selection.interval.zone_ids.length + ' zones'
          : 'full interval'
      }`,
    };

    updateNodeOutputs(workflowId, nodeId, { scope: contract });
  } finally {
    setIsPassing(false);
  }
};
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/evaristo_ariza/ClastOS
npx tsc --noEmit 2>&1 | head -40
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/workflow/components/ScopeOraclePanel.tsx
git commit -m "fix(scope): onPass emits real depth ranges, zones, and respects well+dataset filter"
```

---

## Task 4: Selection reconciliation — orphan cleanup on parent deselect

**Files:**
- Modify: `src/renderer/workflow/components/ScopeOraclePanel.tsx`

When the user deselects a well, its datasets and curves should be dropped from selection. When a dataset is deselected, its curves should be dropped. When the selected well no longer contains the active zonation dataset, `zonation_dataset_id` should be cleared.

- [ ] **Step 1: Add a `reconcileSelection` helper and wire it into `handleSelectionChange`**

In `ScopeOraclePanel.tsx`, add the helper just before the `handleSelectionChange` definition (after the `useState` block, before `handleSelectionChange`):

```typescript
const reconcileSelection = useCallback(
  (next: ScopeSelection): ScopeSelection => {
    if (!universe) return next;

    // Drop datasets whose well is not selected
    const validDatasetIds = next.dataset_ids.filter(did => {
      const ds = universe.datasets.find(d => d.dataset_id === did);
      return ds ? next.well_ids.includes(ds.well_id) : false;
    });

    // Drop curves whose well or dataset is not selected
    const validCurveIds = next.curve_ids.filter(cid => {
      const c = universe.curves.find(cv => cv.curve_id === cid);
      return c
        ? next.well_ids.includes(c.well_id) && validDatasetIds.includes(c.dataset_id)
        : false;
    });

    // Clear zonation dataset if its well is no longer selected
    let interval = next.interval;
    if (interval.zonation_dataset_id) {
      const zonDS = universe.zones.find(z => z.zonation_dataset_id === interval.zonation_dataset_id);
      if (zonDS && !next.well_ids.includes(zonDS.well_id)) {
        interval = { ...interval, zonation_dataset_id: null, zone_ids: [] };
      }
    }

    return { ...next, dataset_ids: validDatasetIds, curve_ids: validCurveIds, interval };
  },
  [universe]
);
```

Then update `handleSelectionChange` to call reconcile:

```typescript
const handleSelectionChange = useCallback((newSelection: ScopeSelection) => {
  const reconciled = reconcileSelection(newSelection);
  setSelection(reconciled);
  updateNodeConfig(workflowId, nodeId, {
    ...config,
    selection: reconciled,
  });
}, [workflowId, nodeId, config, updateNodeConfig, reconcileSelection]);
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/evaristo_ariza/ClastOS
npx tsc --noEmit 2>&1 | head -40
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/workflow/components/ScopeOraclePanel.tsx
git commit -m "fix(scope): reconcile dataset/curve/zone selection when parent well is deselected"
```

---

## Task 5: Show zonation dataset names in the interval dropdown

**Files:**
- Modify: `src/renderer/workflow/components/IntervalSelector.tsx`

The `zonationDatasets` memo extracts only `{ id, wellId }` — no name. Now that `AnnotatedZone` has `zonation_dataset_name`, we can include it.

- [ ] **Step 1: Update `zonationDatasets` memo and the `<option>` label**

In `IntervalSelector.tsx`, replace:

```typescript
const zonationDatasets = useMemo(() => {
  const dsMap: Record<string, { id: string, wellId: string }> = {};
  // If wells are selected, only show zonation datasets for those wells
  const relevantZones = selectedWellIds.length > 0
    ? zones.filter(z => selectedWellIds.includes(z.well_id))
    : zones;
  relevantZones.forEach(z => {
    dsMap[z.zonation_dataset_id] = { id: z.zonation_dataset_id, wellId: z.well_id };
  });
  return Object.values(dsMap);
}, [zones, selectedWellIds]);
```

with:

```typescript
const zonationDatasets = useMemo(() => {
  const dsMap: Record<string, { id: string; name: string; wellId: string }> = {};
  const relevantZones = selectedWellIds.length > 0
    ? zones.filter(z => selectedWellIds.includes(z.well_id))
    : zones;
  relevantZones.forEach(z => {
    dsMap[z.zonation_dataset_id] = {
      id: z.zonation_dataset_id,
      name: z.zonation_dataset_name,
      wellId: z.well_id,
    };
  });
  return Object.values(dsMap);
}, [zones, selectedWellIds]);
```

Then replace the `<option>` inside the `<select>`:

```typescript
{zonationDatasets.map((ds) => (
  <option key={ds.id} value={ds.id}>
    {wellNames[ds.wellId] || ds.wellId.slice(0, 8)} — {ds.name}
  </option>
))}
```

- [ ] **Step 2: Add empty-state warning when zones mode is selected but no datasets exist**

In `IntervalSelector.tsx`, just after the opening `{selection.mode === 'zones' && (` block and before the `<select>`, add a conditional warning:

```typescript
{zonationDatasets.length === 0 && (
  <div className="p-2 text-[9px] text-amber-500 border border-amber-800/40 rounded bg-amber-900/10">
    No zonation datasets found for the selected wells. Deselect wells or switch to Full interval.
  </div>
)}
```

Place this **between** `<div className="p-2 border-b border-slate-800/50 space-y-2">` and the `<select>` element.

- [ ] **Step 3: Verify TypeScript compiles**

```bash
cd /Users/evaristo_ariza/ClastOS
npx tsc --noEmit 2>&1 | head -40
```

Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/renderer/workflow/components/IntervalSelector.tsx
git commit -m "fix(scope): show zonation dataset names in dropdown and warn when none available"
```

---

## Task 6: Remove always-on full_dataset readiness warning

**Files:**
- Modify: `src/renderer/workflow/components/useScopeOracleSelectors.ts`

The warning `'Interval defaulted to full dataset — confirm or switch to zones'` fires on every evaluation in full_dataset mode, which is the default. It is noise that desensitizes the user to real warnings.

- [ ] **Step 1: Remove the warning**

In `useScopeOracleSelectors.ts`, delete these 3 lines (around line 196):

```typescript
if (selection.interval.mode === 'full_dataset') {
    warnings.push('Interval defaulted to full dataset — confirm or switch to zones');
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/evaristo_ariza/ClastOS
npx tsc --noEmit 2>&1 | head -40
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/workflow/components/useScopeOracleSelectors.ts
git commit -m "fix(scope): remove always-on full_dataset readiness warning"
```

---

## Task 7: Handle multiple downstream edges for scope hints

**Files:**
- Modify: `src/renderer/workflow/components/useScopeOracleEffects.ts`

`edges.find(...)` returns only the first match. If Scope is connected to two downstream nodes, the hint is set from whichever edge sorts first, ignoring the other. Collect all downstream hints and take the union of `requiredMeasurements`; use the first unique value as the requirement (same behavior for single-edge case).

- [ ] **Step 1: Replace the edge-detection effect**

In `useScopeOracleEffects.ts`, replace the effect at lines 21–45:

```typescript
// 1. Edge Connection Effect — auto-hydrate requirement from all downstream nodes' scopeHints
useEffect(() => {
  const outgoingEdges = edges.filter((e) => e.sourceNodeId === nodeId);
  if (outgoingEdges.length === 0) {
    if (requirement && requirement.source !== 'manual_override') {
      setRequirement(null);
    }
    return;
  }

  // Collect required measurements from all downstream nodes
  const allMeasurements: string[] = [];
  for (const edge of outgoingEdges) {
    const targetNode = nodes.find((n) => n.id === edge.targetNodeId);
    if (!targetNode) continue;
    const reg = getNodeByType(targetNode.type);
    const hints = reg?.scopeHints;
    if (hints?.requiredMeasurements) {
      allMeasurements.push(...hints.requiredMeasurements);
    }
  }

  if (allMeasurements.length === 0) return;

  // Use first unique measurement as the active requirement
  const newValue = allMeasurements[0];
  if (!requirement || requirement.value !== newValue) {
    setRequirement({
      axis: 'measurement',
      value: newValue,
      source: 'vshale_hint',
    });
  }
}, [edges, nodes, nodeId, requirement, setRequirement]);
```

Also update `restoreFromHint` (lines 75–91) to use the same multi-edge logic:

```typescript
const restoreFromHint = useCallback(() => {
  const edges = useWorkflowStore.getState().getActiveWorkflow()?.edges || [];
  const nodes = useWorkflowStore.getState().getActiveWorkflow()?.nodes || [];
  const outgoingEdges = edges.filter((e) => e.sourceNodeId === nodeId);
  const allMeasurements: string[] = [];
  for (const edge of outgoingEdges) {
    const targetNode = nodes.find((n) => n.id === edge.targetNodeId);
    if (!targetNode) continue;
    const reg = getNodeByType(targetNode.type);
    const hints = reg?.scopeHints;
    if (hints?.requiredMeasurements) {
      allMeasurements.push(...hints.requiredMeasurements);
    }
  }
  if (allMeasurements.length > 0) {
    setRequirement({
      axis: 'measurement',
      value: allMeasurements[0],
      source: 'vshale_hint',
    });
  }
}, [nodeId, setRequirement]);
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
cd /Users/evaristo_ariza/ClastOS
npx tsc --noEmit 2>&1 | head -40
```

Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/workflow/components/useScopeOracleEffects.ts
git commit -m "fix(scope): read scope hints from all downstream edges, not just the first"
```

---

## Task 8: Final compilation check

- [ ] **Step 1: Run full TypeScript check**

```bash
cd /Users/evaristo_ariza/ClastOS
npx tsc --noEmit 2>&1 | head -60
```

Expected: 0 errors.

- [ ] **Step 2: Run all backend tests**

```bash
cd /Users/evaristo_ariza/ClastOS/backend
python -m pytest tests/test_scope_oracle_service.py tests/test_scope_oracle_endpoint.py -v
```

Expected: All tests pass.

---

## Self-Review

### Spec Coverage

| # | Issue | Task |
|---|-------|------|
| 1 | `depth_range_md` hardcoded | Task 1 (SQL), Task 2 (TS type), Task 3 (onPass) |
| 2 | `zones: []` hardcoded | Task 3 |
| 3 | `onPass` ignores well/dataset filter | Task 3 |
| 4 | `zonation_dataset_name` missing | Task 1 (SQL), Task 2 (TS type), Task 5 (dropdown) |
| 5 | No warning when zones mode has no datasets | Task 5 |
| 6 | No selection reconciliation | Task 4 |
| 7 | Zonation dataset not cleared on well deselect | Task 4 |
| 8 | Always-on full_dataset warning | Task 6 |
| 9 | Single edge only | Task 7 |

All 9 issues covered. ✓

### Placeholder Check

No TBD, TODO, or "similar to Task N" entries. ✓

### Type Consistency

- `AnnotatedCurve.depth_min_md` / `.depth_max_md` defined in Task 2, consumed in Task 3 (`c.depth_min_md`, `c.depth_max_md`). ✓
- `AnnotatedZone.zonation_dataset_name` defined in Task 2, consumed in Task 5 (`z.zonation_dataset_name`, `ds.name`). ✓
- `zonationDatasets` shape changes from `{id, wellId}` to `{id, name, wellId}` in Task 5 — both the memo and the JSX are updated in the same step. ✓
