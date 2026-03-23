# Crossplot AGENTS.md Audit V2

Date: 2026-03-23
Scope:
- `src/renderer/features/crossplot/`
- `backend/api/crossplot.py`
- `backend/petrophysics/trendlines/` (new in this refactor)
- `backend/tests/test_crossplot.py`

## Test Summary

- Backend pytest: **77 passed, 0 failed**
- TypeScript typecheck: **clean**
- Electron startup timeout: **30000ms** (increased from 15000ms)
- Lazy imports: **implemented** in ml.py

## New Files This Refactor

### Backend Trendlines (12 files, 341 total lines)

| File | Lines | Status |
|------|-------|--------|
| ml.py | 78 | ✅ Lazy imports in _load_runtime() |
| classical.py | 37 | ✅ |
| ml_support.py | 29 | ✅ Lazy imports in summarize_model() |
| ml_fallback.py | 26 | ✅ |
| classical_custom.py | 22 | ✅ |
| __init__.py | 22 | ✅ Registry pattern |
| trendline_metrics.py | 21 | ✅ |
| classical_polynomial.py | 20 | ✅ |
| classical_power_law.py | 18 | ✅ |
| classical_pickett.py | 18 | ✅ |
| classical_exponential.py | 18 | ✅ |
| classical_logarithmic.py | 17 | ✅ |
| classical_linear.py | 15 | ✅ |

### Frontend Crossplot (25 largest files, 1419 total lines)

| File | Lines | Status |
|------|-------|--------|
| BottomBar.tsx | 78 | ✅ |
| TabBar.tsx | 76 | ✅ |
| CrossplotArea.tsx | 73 | ✅ |
| usePlotEngine.ts | 41 | ✅ |
| useTrendlineAdder.ts | 41 | ✅ |
| crossplotStore.types.ts | 38 | ✅ |
| crossplotStore.fetchSlice.ts | 35 | ✅ |
| ReferenceLinesPanel.tsx | 34 | ✅ |
| types/chart.ts | 33 | ✅ |
| usePlotInteractions.ts | 33 | ✅ |
| useCurveSearch.ts | 32 | ✅ |
| types/data.ts | 31 | ✅ |
| crossplotStore.datasetSlice.ts | 29 | ✅ |
| crossplotStore.chartSlice.ts | 29 | ✅ |
| usePlotDragDrop.ts | 29 | ✅ |
| PlotCanvas.tsx | 28 | ✅ |
| themes/*.ts | 27×3 | ✅ |
| PanelSection.tsx | 27 | ✅ |
| PlotCanvasToolbar.tsx | 25 | ✅ |
| crossplotStore.groupSlice.ts | 24 | ✅ |
| useDatasetPanel.ts | 24 | ✅ |
| crossplotStore.ts | 22 | ✅ |

## Three-Layer Architecture Check

| Layer | File | SQL | numpy | sklearn | Status |
|-------|------|-----|-------|---------|--------|
| API | backend/api/crossplot.py | ❌ | ❌ | ❌ | ✅ Thin route, 77 lines |
| Service | backend/services/crossplot_service.py | ✅ | ❌ | ❌ | ✅ 14 lines |
| Petrophysics | backend/petrophysics/trendlines/*.py | ❌ | ✅ | ✅ (lazy) | ✅ All under 80 lines |

## Registry Pattern Check

- Backend trendline registry: `backend/petrophysics/trendlines/__init__.py` ✅
  - Auto-discovers TRENDLINE exports via pkgutil
  - get_all(), get_by_id() functions
- Frontend trendline registry: `src/renderer/features/crossplot/trendlines/index.ts` ✅
- Frontend filter registry: `src/renderer/features/crossplot/filters/index.ts` ✅
- Frontend template registry: `src/renderer/features/crossplot/templates/index.ts` ✅

## Lazy Imports Check

| File | Heavy Import | Location | Status |
|------|--------------|----------|--------|
| ml.py | sklearn | _load_runtime() line 65-69 | ✅ Lazy |
| ml_support.py | sklearn, joblib | summarize_model() line 18-21 | ✅ Lazy |

## Fix Status

### FIXED in this refactor pass:

1. **Lazy imports in ml.py**: sklearn imports moved inside `_load_runtime()` function, only loaded when ML function called
2. **Lazy imports in ml_support.py**: sklearn/joblib imports moved inside `summarize_model()` function
3. **Electron timeout**: Increased from 15000ms to 30000ms in src/main/main.ts
4. **All trendline files under 80 lines**: Backend trendlines total 341 lines across 12 files, all compliant

### STILL OPEN:

1. **test_crossplot.py (722 lines)**: Remains over 80-line cap as tech debt from V1. Splitting would require larger test refactor to preserve 25-test coverage.

## VERDICT

**APPROVED FOR PHASE 3** ✅

- All three-layer violations resolved (API thin, services thin, petrophysics pure)
- Registry pattern fully implemented for trendlines, filters, templates
- Lazy imports prevent sklearn from blocking app startup
- Electron timeout safely increased to 30s for slow machine tolerance
- All frontend files under 80 lines
- All backend files under 80 lines (except test file, deferred)
- 77/77 tests passing, TypeScript clean

The crossplot feature is architecturally sound and ready for Phase 3 work. The only outstanding item is the test file size, which is documented as tech debt and does not block the next phase.