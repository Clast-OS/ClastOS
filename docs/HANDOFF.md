# ClastOS Handoff — Single Pane Document Tabs

**Last agent:** opencode (single pane-main document tabs fix)
**Date:** 2026-04-03

## Completed (latest session)
- **Single pane document tabs:** All documents now open as tabs within a single `pane-main` pane instead of separate mosaic panes.
- **Persist version reset:** Bumped workspaceStore persist version to 4 with unconditional migration that resets to single-pane defaults on any version mismatch.
- **openDocument forced to pane-main:** `openDocument()` now ignores the `paneId` parameter entirely — always targets `'pane-main'`.
- **Keyboard shortcuts fixed:** `useAppKeyboardShortcuts.ts` no longer references `pane-left`/`pane-right` — all shortcuts now open in the single pane.

## Files Modified (latest session)
- `src/renderer/stores/workspaceStore.ts` — Version 4, unconditional migrate reset, `openDocument` ignores paneId
- `src/renderer/hooks/useAppKeyboardShortcuts.ts` — Removed `pane-left`/`pane-right` references

## Completed (previous sessions)
- **PlotRegistry system:** Universal contract (`PlotRegistration`) for all plot types. Drives Plot menu, DocumentRenderer, PropertiesDock, Workflow node palette, Agent tool catalog.
- **Persistent workspace via electron-store:** Zustand persist uses electron-store (disk file) instead of localStorage. `backgroundThrottling: false` and `will-navigate` guard prevent renderer reload on screen sleep.
- **Clean workspace + top nav launcher:** Single pane default, Plot/Workflow/Dashboard nav, canvas drag-to-open.
- **White background → #0F1117:** Nuclear CSS overrides for all mosaic elements.

## Last Committed
- "fix: all documents open in single pane-main"
- "docs: update CODEMAP for PlotRegistry"
- "feat(registry): PlotRegistry — universal contract for all plot types including workflow nodes and agent interface"

## Next Steps
- **Wire curveData into canvasStore:** So `PropertiesDock` can show data range stats in curve properties
- **Crosshair Synchronization:** Depth line sync between WellCanvasView and PlotCanvas
- **Advanced Trendline Labels:** Math-rich labels (R², Slope, Intercept) on trendlines
- **WorkflowView node palette:** Use `getWorkflowNodes()` to populate visualization nodes
- **Crossplot state persistence:** Not yet persisted to disk

## Warnings
- **Depth Precision:** Always use `round(depth, 4)` when parsing or comparing depths.
- **Composite Key Format:** `well_id|depth` — do not change separator.
- **API route split:** Project item deletion routes moved to `api/project_items.py`.
- **DocumentPaneLaunchButtons.tsx** is orphaned (no imports). Safe to delete.
- **CanvasPropertiesWrapper.tsx** and **CrossplotPropertiesPanel.tsx** are orphaned. Safe to delete.
- **DocumentType is `string`** — loses compile-time exhaustiveness checks.
