Last agent: Antigravity
Completed:
  - Implemented Viewport Auto-fit: Engine now automatically calculates data extents and fits the view with 10% padding on first render and axis changes.
  - Added Manual Viewport Reset: Users can double-click the canvas to re-fit the view to the current data.
  - Improved Pan Feedback: Added `grab`/`grabbing` cursor states during panning and `crosshair` for selection tools.
  - Fixed Viewport Snapping: Engine-level `setData` now honors `resetViewport` flag to prevent unwanted snaps during regular updates.
  - Fixed PlotCanvas logic: Correctly unmounted overlays to prevent interaction blocking while maintaining persistence for the engine container.
Next:
  - Implement full backend integration for `DisplayPanel` (point size, opacity, color ramp).
  - Wire `ReferenceLinesPanel` to the mineral lines registry.
  - Fix legacy type errors in `WellCanvasView.tsx` (16 errors).
Warnings:
  - `WellCanvasView.tsx` has 16 pre-existing errors related to `CanvasStore` signature changes from previous sprints.
  - All temporary debug logs have been removed from `PlotCanvas.tsx` and `crossplotStore.ts`.
