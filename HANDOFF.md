Last agent: Claude Opus 4.6
Completed:
- FIX: Revert drag-drop to original event-bubbling approach
  - Root cause: commits ad99f88..7018684 progressively broke drag-drop by
    removing working surfaceRef handlers and replacing them with an overlay
    that could never receive events through the GPU-composited Pixi canvas.
  - WellCanvasView.tsx: restored handleDragOver/handleDragLeave/handleDrop
    as React handlers on surfaceRef (drag events bubble from Pixi canvas).
    Removed overlay div, overlayRef, window dragstart/dragend/drop listeners,
    and containerRef pointer-events manipulation.
  - appStore.ts: removed isDragging/setIsDragging (no longer needed).
  - Kept CurveNode <div> → <> fragment change from ad99f88 (benign).

- FIX: Drag cancelled instantly because CurveNode DOM element was unmounted
  - Root cause: CurveNode is an inner function component inside ProjectBrowser.
    Any state change that re-rendered ProjectBrowser created a new CurveNode
    function reference → React unmounted the old DOM → browser cancelled drag.
    setCurrentView('wellCanvas') in handleCurveDragStart triggered this via
    useAppStore() without a selector (subscribed to entire store).
  - Fix 1: removed setCurrentView('wellCanvas') from handleCurveDragStart
    (user must already be on wellCanvas to see the drop target — it was a no-op
    that only caused harm)
  - Fix 2: changed useAppStore() to useAppStore((s) => s.setCurrentView) so
    ProjectBrowser only re-renders when the setter itself changes (never).
  - TypeScript typecheck clean.

Previous work (TASK-025 series):
- 025A: Created text_curve_data table in schema
- 025B: Created migrate_formation_tops.py script
- 025C: CSV importer writes to dataset+curves model
- 025D: GET /wells returns all dataset types
- 025E: Frontend project browser uses dataset model
- 025F: Removed formation_tops table
- 025G: Formation tops datasets now visible in Project Browser

Next:
- Continue with other features

Warnings:
- test_crossplot.py (722 lines) remains over 80-line cap as tech debt
