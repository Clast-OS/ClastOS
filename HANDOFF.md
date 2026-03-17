Last agent: Antigravity
Completed:
  - Fixed X-axis visibility by increasing engine margins (bottom: 64) and refactoring `PlotCanvas.tsx` layout.
  - Implemented SVG-based histograms (Top/Right) in `PlotCanvas.tsx`, updating in real-time on pan/zoom.
  - Added "Selection Insight" floating panel for box-select statistics.
  - Wired all Display Panel settings (Point size, Opacity, Histograms toggle) to the engine.
  - Added `showMineralLines` to `CrossplotConfig` and wired the "Mineral lines" toggle in `ReferenceLinesPanel.tsx`.
  - Added axis labels with units (auto-detection for common curves like DEN, NEU).
  - Fixed ghost vertical lines at X=0 by implementing backend scaling for mineral lines (V/V vs PU mismatch).
  - Implemented PIXI masking in `CrossplotEngine` for point/line clipping.

Next:
  - Implement "Fluid lines" and "Porosity contours" (Phase 2).
  - Add more sophisticated "Facies Picker" logic and "Selection Insight" editing.
  - Refine context menu actions (Copy/Export/Share).

Warnings:
  - Margins in `CrossplotEngine.ts` are now larger (L:90, R:40, T:40, B:100) to support labels.
  - `PlotCanvas.tsx` uses `absolute inset-0` for the canvas to avoid flex-clipping issues.
  - Backend scaling for mineral lines assumes curves with `max_value > 1.0` are in PU (0-100).
