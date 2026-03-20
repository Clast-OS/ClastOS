Last agent: Antigravity
Completed:
  - Implemented advanced selection tools: Box, Brush, Polygon, and Lasso.
  - Made Brush, Polygon, and Lasso selections additive (persistent) across multiple actions.
  - Added persistent selection Set in `CrossplotEngine` to keep highlights synced during pan/zoom.
  - Implemented bidirectional selection synchronization between `CrossplotEngine` and global `appStore`.
  - Added "Clear Selection" to the crossplot context menu via the engine's new `clearSelection` method.
  - Fixed brush cursor and lasso preview visibility/synchronization during active interaction.

Next:
  - Implement "Fluid lines" and "Porosity contours" (Phase 2).
  - Refine "Facies Picker" logic and "Selection Insight" editing.
  - Integrate specific statistical exports for selected point clusters.

Warnings:
  - `CrossplotEngine.renderSelection` is now public to allow external synchronization from `PlotCanvas.tsx`.
  - Selection is stored as a `Set<number>` of depths for high-performance lookup and rendering.
  - Always call `engine.renderSelection()` (no args) to redraw current selection, or `engine.renderSelection(depths)` to replace it.
