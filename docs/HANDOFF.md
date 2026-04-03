# ClastOS Handoff — Clean Workspace + Top Nav Launcher

**Last agent:** opencode (white background fix + persisted state reset)
**Date:** 2026-04-03

## Completed (latest session)
- **White background → #0F1117:** Added nuclear CSS overrides for all mosaic elements (`.mosaic`, `.mosaic-root`, `.mosaic-tile`, `.mosaic-window`, `.mosaic-window-body`, `.mosaic-drop-target`, `.mosaic-preview`) with `background: #0F1117 !important` and `.mosaic-split { background: #1E2530 !important }`. Added `.mosaic * { border-color: #1E2530 }` to override any white borders.
- **Persisted state reset:** Added `version: 2` with `migrate` function to `workspaceStore` persist config. On startup, `main.ts` now calls `store.delete('clastos-workspace')` to clear any stale electron-store state that overrides the single-pane default.

## Completed (previous session)
- **UX Architecture Reset — Clean Workspace + Top Nav Launcher:**
  - **Background color:** Changed all `#0D1117` → `#0F1117` in AppShell, Toolbar, ProjectBrowserDock, and mosaic root (index.css)
  - **Removed placeholder text:** DocumentPane now returns `null` when empty (silent dark space). Removed "Open a project to get started" and `DocumentPaneLaunchButtons` usage
  - **Single pane default:** `workspaceStore` now defaults to `MosaicNode<string> = 'pane-main'` with one full-width pane instead of two split panes
  - **Top navigation bar:** Added `Plot`, `Workflow`, `Dashboard` text buttons centered in Toolbar. Active state uses underline. No background pills
  - **Plot dropdown menu:** Clicking "Plot" shows dropdown with "Well Canvas" and "Crossplot" options (with icons). Clicking opens document in the active pane
  - **Workflow/Dashboard:** Workflow opens directly. Dashboard shows "Coming soon" in console (placeholder)
  - **Document opening:** `openDocument()` in workspaceStore now accepts optional `paneId` — defaults to first available pane
  - **Canvas drag-to-open:** Added `CANVAS_DRAG_MIME` and `CanvasDragPayload` to drag types. CanvasFolder items are draggable. AppShell has drop handler that opens dropped canvas as a Well Canvas document
  - **Mosaic toolbar hidden:** Already handled via CSS (`.clastos-mosaic .mosaic-window-toolbar { display: none; }`) — verified

## Files Changed (latest session)
- `src/renderer/stores/workspaceStore.ts` — Added `version: 2` and `migrate` function to persist config
- `src/renderer/index.css` — Added nuclear mosaic CSS overrides for all `.mosaic` elements
- `src/main/main.ts` — Added `store.delete('clastos-workspace')` on startup to clear stale state

## Files Changed (previous session)
- `src/renderer/components/AppShell.tsx` — Added canvas drop handler, `#0F1117` bg
- `src/renderer/components/DocumentPane.tsx` — Removed placeholder/launch buttons, returns null when empty
- `src/renderer/stores/workspaceStore.types.ts` — Made paneId optional in openDocument signature
- `src/renderer/features/app/components/Toolbar.tsx` — Rewritten with Plot/Workflow/Dashboard nav + Plot dropdown
- `src/renderer/components/ProjectBrowserDock.tsx` — `#0D1117` → `#0F1117`
- `src/renderer/features/project-browser/components/CanvasFolder.tsx` — Added `draggable` + `onCanvasDragStart`
- `src/renderer/features/project-browser/components/WellNode.tsx` — Added `onCanvasDragStart` prop passthrough
- `src/renderer/features/project-browser/ProjectBrowser.tsx` — Added `handleCanvasDragStart` wiring
- `src/renderer/features/project-browser/hooks/useProjectBrowserOpenActions.ts` — Added `handleCanvasDragStart`
- `src/renderer/shared/types/drag.ts` — Added `CANVAS_DRAG_MIME` and `CanvasDragPayload`
- `docs/CODEMAP.md` — Updated with new files and store changes

## Last Committed
- "feat(frontend): clean workspace, top nav launcher, on-demand document opening"

## Next Steps
- **Wire curveData into canvasStore:** So `PropertiesDock` can show data range stats in curve properties (min/max/mean per curve in the properties sidebar)
- **Crosshair Synchronization:** Implement crosshair (depth line) sync between `WellCanvasView` and `PlotCanvas` so that hovering a point in the crossplot highlights the same depth in the well view (and vice versa).
- **Advanced Trendline Labels:** Add math-rich labels (R², Slope, Intercept) directly on the trendlines in the HUD.

## Warnings
- **Depth Precision:** Always use `round(depth, 4)` when parsing or comparing depths between frontend and backend to avoid IEEE 754 precision ghosts.
- **Composite Key Format:** The format is strictly `well_id|depth`. Do not change the separator without updating both the engine and the API.
- **API route split:** Project item deletion routes moved from `api/projects.py` to `api/project_items.py`. Update any references accordingly.
- **DocumentPaneLaunchButtons.tsx** is now orphaned (no imports). Safe to delete on next cleanup pass.
- **Persisted state:** `store.delete('clastos-workspace')` runs on every startup. Once the version migration is confirmed working, consider making it conditional (only delete if version < 2) to avoid unnecessary resets.
