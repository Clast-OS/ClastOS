# ClastOS Handoff — Phase 2 Selection & Trendlines

**Last agent:** Antigravity
**Date:** 2026-03-20

## Completed
- **Composite ID System:** Migrated the entire selection and categorization model to `wellId|depth` strings. This resolves multi-well depth collisions and ensures 100% accuracy in selections and trendline filtering.
- **CrossplotEngine Migration:**
    - Updated `selectedDepths` to `Set<string>`.
    - Refactored `drawPoints` to use a `Map<string, string>` for categorical color lookups based on composite IDs.
    - Updated all selection tools (Box, Brush, Polygon) to emit and manage composite IDs.
- **Backend Trendline Fixes:**
    - Updated `TrendlineClassicalRequest` and `TrendlineMLRequest` Pydantic models to accept `list[str]` for depths.
    - Enhanced calculation logic in `crossplot.py` to parse `wellId|depth` and filter data on a per-well basis before regression.
- **UI Synchronization:**
    - Verified `TrendlinesPanel` and `PlotCanvas` correctly handle the new string-based selection format.
- **Constitution Compliance:** Added missing `typecheck` script to `package.json`.
- **Functional Axis Dropdowns:**
    - Added `/crossplot/available-curves` backend endpoint for mnemonic discovery across wells.
    - Implemented `CurveDropdown.tsx` component with dynamic fetching and loading states.
    - Fully integrated X, Y, and Color (Well/Depth/etc) selection into the `BottomBar.tsx` for real-time plot updates.

## Next Steps
- **Crosshair Synchronization:** Implement crosshair (depth line) sync between `WellCanvasView` and `PlotCanvas` so that hovering a point in the crossplot highlights the same depth in the well view (and vice versa).
- **Advanced Trendline Labels:** Add math-rich labels (R², Slope, Intercept) directly on the trendlines in the HUD.
- **Selection Persistence:** Ensure selections are saved and restored when switching between different crossplot charts.

## Warnings
- **Depth Precision:** Always use `round(depth, 4)` when parsing or comparing depths between frontend and backend to avoid IEEE 754 precision ghosts.
- **Composite Key Format:** The format is strictly `well_id|depth`. Do not change the separator without updating both the engine and the API.
