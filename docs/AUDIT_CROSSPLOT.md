# Crossplot AGENTS.md Audit

Date: 2026-03-22
Scope:
- `src/renderer/features/crossplot/`
- `backend/api/crossplot.py`
- `backend/petrophysics/equations/` (crossplot-related)
- `backend/tests/test_crossplot.py`

Test summary:
- `backend/tests/test_crossplot.py` exists: yes
- Original 24 spec tests present: yes
- Extra tests present: `test_resolve_curve_empty_term`
- Missing spec tests: none
- Scoped pytest run: `25 passed, 0 failed`
- Full backend pytest run: `77 passed, 0 failed`
- `npm run typecheck --silent`: clean
- `canvasStore` / Well Canvas rendering leakage found in crossplot feature: no

## File Reports

File: src/renderer/features/crossplot/components/BottomBar.tsx
Lines: 78
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/CrossplotArea.tsx
Lines: 73
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/CurveSearchResults.tsx
Lines: 7
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/CurveSearchSelect.tsx
Lines: 12
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/CurveSearchSelect.types.ts
Lines: 5
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/LeftPanel.tsx
Lines: 18
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/PlotCanvas.tsx
Lines: 28
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/PlotCanvasContextMenu.tsx
Lines: 20
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/PlotCanvasEmptyState.tsx
Lines: 8
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/PlotCanvasLegend.tsx
Lines: 17
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/PlotCanvasToolbar.tsx
Lines: 25
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/RightPanel.tsx
Lines: 18
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/TabBar.tsx
Lines: 76
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/ThemeSwitcher.tsx
Lines: 19
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/AxesPanel.tsx
Lines: 14
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/AxisRow.tsx
Lines: 7
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/ColorAxisSection.tsx
Lines: 9
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/DatasetPanel.tsx
Lines: 15
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/DatasetRow.tsx
Lines: 10
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/DisplayPanel.tsx
Lines: 12
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/FilterEditor.tsx
Lines: 7
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/FilterRow.tsx
Lines: 11
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/FiltersPanel.tsx
Lines: 16
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/HistogramToggles.tsx
Lines: 3
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/PanelSection.tsx
Lines: 27
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/PointAppearance.tsx
Lines: 5
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/ReferenceLinesPanel.tsx
Lines: 34
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/TrendlineAdder.tsx
Lines: 10
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/TrendlineGroupList.tsx
Lines: 9
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/TrendlineRow.tsx
Lines: 16
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/TrendlinesPanel.tsx
Lines: 15
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/TrendlinesPanel.types.ts
Lines: 12
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/WellPicker.tsx
Lines: 7
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/axisDefaults.ts
Lines: 5
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/createFilter.ts
Lines: 11
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/datasetColors.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/filterLabel.ts
Lines: 12
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/useDatasetPanel.ts
Lines: 24
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/useTrendlineAdder.ts
Lines: 41
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/plotCanvas.constants.ts
Lines: 17
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/useCurveSearch.ts
Lines: 32
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/usePlotData.ts
Lines: 16
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/usePlotDragDrop.ts
Lines: 29
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/usePlotEngine.ts
Lines: 41
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/usePlotInteractions.ts
Lines: 33
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.chartSlice.ts
Lines: 29
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.datasetSlice.ts
Lines: 29
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.defaults.ts
Lines: 20
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.fetchSlice.ts
Lines: 35
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.fetchUrls.ts
Lines: 10
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.filterSlice.ts
Lines: 20
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.groupSlice.ts
Lines: 24
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.selectionSlice.ts
Lines: 14
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.trendlineSlice.ts
Lines: 11
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.ts
Lines: 22
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/crossplotStore.types.ts
Lines: 38
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/filters/cluster.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/filters/curveExpression.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/filters/depthRange.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/filters/formation.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/filters/index.ts
Lines: 9
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/filters/well.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/templates/index.ts
Lines: 10
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/templates/neutronDensityGeneric.ts
Lines: 11
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/themes/dark.ts
Lines: 27
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/themes/deuteranopia.ts
Lines: 27
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/themes/north_sea.ts
Lines: 27
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/exponential.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/gaussianProcess.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/gradientBoosting.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/index.ts
Lines: 11
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/linear.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/logarithmic.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/polynomial2.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/powerLaw.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/trendlines/randomForest.ts
Lines: 1
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/types/chart.ts
Lines: 33
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/types/data.ts
Lines: 31
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/types/filter.ts
Lines: 15
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/types/index.ts
Lines: 19
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/types/theme.ts
Lines: 12
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/types/trendline.ts
Lines: 17
Violations:
- None
Clean: yes

File: backend/api/crossplot.py
Lines: 77
Violations:
- None
Clean: yes

File: backend/petrophysics/equations/__init__.py
Lines: 42
Violations:
- None
Clean: yes

File: backend/petrophysics/equations/linear.py
Lines: 27
Violations:
- None
Clean: yes

File: backend/petrophysics/equations/polynomial.py
Lines: 39
Violations:
- None
Clean: yes

File: backend/petrophysics/equations/power_law.py
Lines: 33
Violations:
- None
Clean: yes

File: backend/petrophysics/equations/exponential.py
Lines: 31
Violations:
- None
Clean: yes

File: backend/petrophysics/equations/logarithmic.py
Lines: 29
Violations:
- None
Clean: yes

File: backend/petrophysics/equations/pickett.py
Lines: 35
Violations:
- None
Clean: yes

File: backend/tests/test_crossplot.py
Lines: 722
Violations:
- File Size at line 1: File is 722 lines; AGENTS caps files at 80 lines.
Clean: no

## Fix Status

Priority 1 fixed in this refactor pass:
- `backend/api/crossplot.py` is now a thin route module under 80 lines with no SQL, numpy, scipy, or sklearn imports.
- Added `backend/services/crossplot_service.py` and moved crossplot DB logic into services.
- Added `backend/petrophysics/trendlines/` and moved classical/ML fitting logic out of the API layer.
- Split all named oversized frontend crossplot files under the 80-line cap.
- Split `CurveSearchSelect.tsx` under the 80-line cap and removed the extra type export from the component file.
- Added frontend trendline, filter, and template registries so menu/config discovery is file-based instead of hardcoded.

Priority 1 still open:
- None

Priority 2 fixed in this refactor pass:
- Frontend trendline registry implemented under `src/renderer/features/crossplot/trendlines/`.
- Frontend filter registry implemented under `src/renderer/features/crossplot/filters/`.
- Frontend template registry implemented under `src/renderer/features/crossplot/templates/`.
- Legacy crossplot equation modules no longer export `evaluate()` in addition to `EQUATION` + `compute()`.

Priority 2 still open:
- None

Priority 3 logged as tech debt:
- `backend/tests/test_crossplot.py` remains over the 80-line cap; splitting that test module would be a larger test refactor and was deferred to preserve the current 25-test crossplot coverage unchanged.
