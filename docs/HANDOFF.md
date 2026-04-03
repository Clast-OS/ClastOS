# ClastOS Handoff — Persistent Workspace via electron-store

**Last agent:** opencode (electron-store persistence + screen-sleep protection)
**Date:** 2026-04-03

## Completed (latest session)
- **Replace localStorage with electron-store for Zustand persist:** Created `src/renderer/lib/electronStorage.ts` — a `StateStorage` adapter that reads/writes via `window.electronAPI` IPC to electron-store (disk file). Survives renderer reloads, screen saver, app restarts, and system sleep.
- **workspaceStore migrated:** Added `storage: createJSONStorage(() => electronStorage)`, bumped version to 3, and now persists `panes` alongside layout (previously excluded).
- **Removed unconditional state reset:** Removed `store.delete('clastos-workspace')` from `main.ts` — state now persists across restarts via electron-store.
- **Screen-sleep protection:** Added `backgroundThrottling: false` to BrowserWindow `webPreferences` and `will-navigate` guard to prevent renderer reload on display sleep/wake.

## Completed (previous sessions)
- **White background → #0F1117:** Added nuclear CSS overrides for all mosaic elements
- **Persisted state reset:** Added `version: 2` with `migrate` function (now superseded by v3)
- **UX Architecture Reset — Clean Workspace + Top Nav Launcher:**
  - Single pane default, removed placeholder text, top nav with Plot/Workflow/Dashboard
  - Plot dropdown with Well Canvas / Crossplot options
  - Canvas drag-to-open from ProjectBrowser tree
  - All `#0D1117` → `#0F1117` background colors

## Files Changed (latest session)
- `src/renderer/lib/electronStorage.ts` — NEW: Zustand `StateStorage` adapter using electron-store IPC
- `src/renderer/stores/workspaceStore.ts` — Uses `electronStorage` instead of localStorage, version 3, persists panes
- `src/main/main.ts` — Removed `store.delete('clastos-workspace')`, added `backgroundThrottling: false` and `will-navigate` guard

## Last Committed
- "fix: single dark pane default, remove white background"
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
- **Pre-existing LSP error:** `src/main/main.ts:9` — `projectName` option on electron-store `Store` constructor. This is a type mismatch in electron-store v11 but works at runtime. Do not "fix" unless upgrading the package.
- **Crossplot state:** Not yet persisted to disk. Currently lives only in memory. If screen saver causes renderer reload, crossplot config will be lost.
