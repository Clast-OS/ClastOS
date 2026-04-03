# ClastOS Handoff — Layout Chrome Cleanup

**Last agent:** Claude Sonnet 4.6 (layout chrome cleanup)
**Date:** 2026-04-03

## Completed
- **Layout Chrome Cleanup:**
  - Removed `CanvasTabBar` from `WellCanvasView` (tab management moved to DocumentPane / workspaceStore)
  - Removed floating `PropertiesPanel` from `CanvasOverlay` and `WellCanvasView`
  - Simplified `AnalysisView` to a standalone `CrossplotArea` (no embedded RightPanel)
  - Removed `RightPanel` from `CrossplotArea` and `BottomBar`
  - Added launch buttons and project guard to `DocumentPane` empty state (`DocumentPaneLaunchButtons.tsx`)
  - Changed `PropertiesPanel` CSS to dock-compatible (`w-full h-full`) for right-dock rendering
  - Created `CrossplotPropertiesPanel.tsx` wrapper (crossplot context for PropertiesPanel)
  - Created `CanvasPropertiesWrapper.tsx` (reads `canvasStore`, drives `PropertiesPanel` for well canvas context)
  - Created context-sensitive `PropertiesDock` / `PropertiesDockContent`: `well_canvas` → `CanvasPropertiesWrapper`, `crossplot` → `CrossplotPropertiesPanel`
  - `workspaceStore`: empty default panes, `focusedDocumentType` tracking, no pane persistence

## Last Committed
- "Fix backend architecture violations and remove debug logging"
- "docs: update HANDOFF and CODEMAP for layout chrome cleanup"

## Next Steps
- **Wire curveData into canvasStore:** So `PropertiesDock` can show data range stats in curve properties (min/max/mean per curve in the properties sidebar)
- **Crosshair Synchronization:** Implement crosshair (depth line) sync between `WellCanvasView` and `PlotCanvas` so that hovering a point in the crossplot highlights the same depth in the well view (and vice versa).
- **Advanced Trendline Labels:** Add math-rich labels (R², Slope, Intercept) directly on the trendlines in the HUD.

## Warnings
- **Depth Precision:** Always use `round(depth, 4)` when parsing or comparing depths between frontend and backend to avoid IEEE 754 precision ghosts.
- **Composite Key Format:** The format is strictly `well_id|depth`. Do not change the separator without updating both the engine and the API.
- **API route split:** Project item deletion routes moved from `api/projects.py` to `api/project_items.py`. Update any references accordingly.
