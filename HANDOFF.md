Last agent: Antigravity
Completed:
  - Rewrote PlotCanvas.tsx: Removed all conflicting React mouse handlers (onMouseDown/Up/Leave/DoubleClick) that were fighting with CrossplotEngine's native DOM listeners.
  - Cursor management: grab/grabbing/crosshair cursors set directly on the canvas element inside CrossplotEngine.setupInteraction/handlePointerDown/handlePointerUp/handlePointerLeave.
  - Auto-fit viewport: fitToData() computes data extents + 10% padding and is called from render() on first frame. Double-click calls resetFit().
  - Fixed handlePointerLeave: Now resets isPanning, isSelecting, lastPointer so pan doesn't stick.
  - Removed all debug console.log from crossplotStore.ts fetchData.
  - Empty-state overlays use pointer-events-none so they never block canvas interaction.
Next:
  - Implement full backend integration for DisplayPanel (point size, opacity, color ramp).
  - Wire ReferenceLinesPanel to mineral lines registry.
  - Fix legacy type errors in WellCanvasView.tsx (16 errors).
Warnings:
  - WellCanvasView.tsx has 16 pre-existing errors related to CanvasStore signature changes from previous sprints.
