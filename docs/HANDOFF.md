# ClastOS Handoff — PlotRegistry Universal Contract

**Last agent:** opencode (PlotRegistry — universal contract for all plot types)
**Date:** 2026-04-03

## Completed (latest session)
- **PlotRegistry system:** Created `src/renderer/plots/` — a universal contract (`PlotRegistration`) that every visual tool implements. Drives Plot menu, DocumentRenderer, PropertiesDock, Workflow node palette, and Agent tool catalog.
- **Core types:** `src/renderer/plots/types.ts` — `PlotRegistration`, `PlotDocument`, `WorkflowPort`, `PortType`, `SelectionType`, `AgentContext`, `ValidationResult`, component props interfaces.
- **Well Canvas registration:** `src/renderer/plots/well_canvas/` — `WellCanvasPlot` with `BarChart2` icon, `Logs` menu group, `Visualization` node category.
- **Crossplot registration:** `src/renderer/plots/crossplot/` — `CrossplotPlot` with `ScatterChart` icon, `Analysis` menu group, `Visualization` node category.
- **Registry index:** `src/renderer/plots/index.tsx` — `PLOT_REGISTRY` array, `getPlotRegistration()`, `getPlotsByGroup()`, `getWorkflowNodes()`, `getAgentTools()`.
- **DocumentRenderer:** Replaced hardcoded component map with registry lookup via `getPlotRegistration()`.
- **PropertiesDockContent:** Replaced hardcoded `focusedDocumentType` switch with registry-driven `propertiesComponent` rendering.
- **Toolbar Plot menu:** Replaced hardcoded Well Canvas/Crossplot buttons with `getPlotsByGroup()` rendering — grouped by `menuGroup` with icons and descriptions.
- **workspaceStore:** Added `updateDocumentConfig(docId, config)` for config propagation. Added `config`, `createdAt`, `modifiedAt` fields to `OpenDocument`.
- **DocumentType:** Changed from union literal to `string` to support extensible plot types.
- **Verified:** No hardcoded `type === 'crossplot'` or `type === 'well_canvas'` checks outside registration files.

## Files Created
- `src/renderer/plots/types.ts` — Core types for PlotRegistry contract
- `src/renderer/plots/index.tsx` — Registry index + helper functions
- `src/renderer/plots/well_canvas/index.ts` — WellCanvasPlot registration
- `src/renderer/plots/well_canvas/WellCanvasProperties.tsx` — Properties wrapper
- `src/renderer/plots/well_canvas/WellCanvasPlotComponent.tsx` — Component wrapper
- `src/renderer/plots/crossplot/index.ts` — CrossplotPlot registration
- `src/renderer/plots/crossplot/CrossplotProperties.tsx` — Properties wrapper
- `src/renderer/plots/crossplot/CrossplotPlotComponent.tsx` — Component wrapper

## Files Modified
- `src/renderer/components/DocumentRenderer.tsx` — Uses registry instead of hardcoded map
- `src/renderer/components/PropertiesDockContent.tsx` — Uses registry instead of type switch
- `src/renderer/features/app/components/Toolbar.tsx` — Uses `getPlotsByGroup()` for Plot menu
- `src/renderer/stores/workspaceStore.ts` — Added `updateDocumentConfig`
- `src/renderer/stores/workspaceStore.types.ts` — Added `config`, `createdAt`, `modifiedAt` to `OpenDocument`; `DocumentType` → `string`

## Last Committed
- "fix: electron-store type error in main.ts"
- "docs: update HANDOFF after electron-store type fix"
- "fix: persistent workspace using electron-store, prevent renderer reload"
- "fix: single dark pane default, remove white background"
- "feat(frontend): clean workspace, top nav launcher, on-demand document opening"

## Next Steps
- **Wire curveData into canvasStore:** So `PropertiesDock` can show data range stats in curve properties (min/max/mean per curve in the properties sidebar)
- **Crosshair Synchronization:** Implement crosshair (depth line) sync between `WellCanvasView` and `PlotCanvas` so that hovering a point in the crossplot highlights the same depth in the well view (and vice versa).
- **Advanced Trendline Labels:** Add math-rich labels (R², Slope, Intercept) directly on the trendlines in the HUD.
- **WorkflowView node palette:** Use `getWorkflowNodes()` to populate visualization nodes (currently hardcoded).
- **Crossplot state persistence:** Not yet persisted to disk. Currently lives only in memory.

## Warnings
- **Depth Precision:** Always use `round(depth, 4)` when parsing or comparing depths between frontend and backend to avoid IEEE 754 precision ghosts.
- **Composite Key Format:** The format is strictly `well_id|depth`. Do not change the separator without updating both the engine and the API.
- **API route split:** Project item deletion routes moved from `api/projects.py` to `api/project_items.py`. Update any references accordingly.
- **DocumentPaneLaunchButtons.tsx** is orphaned (no imports). Safe to delete.
- **CanvasPropertiesWrapper.tsx** and **CrossplotPropertiesPanel.tsx** are orphaned by PropertiesDockContent rewrite. Safe to delete.
- **DocumentType is now `string`** — no longer a union literal. This enables extensibility but loses compile-time exhaustiveness checks.
