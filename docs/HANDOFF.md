# ClastOS Handoff — flexlayout-react Docking Workspace

**Last agent:** opencode (visual hierarchy: pane tabs vs plot tabs)
**Date:** 2026-04-03

## Completed (latest session)
- **Visual hierarchy between pane tabs and plot tabs:**
  - **Pane tabs (WorkspaceTabs):** 36px height, darker background (#0B0F14), 12px semibold font, LayoutGrid icon, 2px blue active underline — feels like primary navigation
  - **Plot tabs (flexlayout):** 28px height, transparent background, 11px regular font, 1px subtle active underline, lighter colors — feels local to content
  - Structural separation via distinct backgrounds: pane tabs on #0B0F14, plot tabs on #0F1117 with subtle divider

## Completed (previous sessions)
- **Absolute container for flexlayout:** DockingLayout wrapper uses `position: absolute; inset: 0` as required by flexlayout-react for proper sizing.
- **Persist version → 6:** Clears all stale tabs from previous test clicks, resets to empty "Pane 1" workspace.
- **DockingLayout hooks order and model rebuild:** All hooks before conditional returns. Model only rebuilds when tab structure changes (`modelKey` ref), not on every splitter drag. Switched from `light.css` to `dark.css`.
- **Default pane on startup:** Store initializes with one workspace (`pane-default`, named "Pane 1") and `activeWorkspaceId` set to it. Persist version 6 with `migrate` that resets to defaults. `window.__workspaceStore` for DevTools debugging.
- **Replaced react-mosaic-component with flexlayout-react:** Full docking workspace with drag-to-split, tabs within panels, resizable splitters, and JSON serialization.
- **workspaceStore rewrite:** New store with `Workspace[]` array, `activeWorkspaceId`, `createWorkspace`, `deleteWorkspace`, `renameWorkspace`, `duplicateWorkspace`, `openPlotInWorkspace`. Each workspace has its own `IJsonModel` layout persisted via electron-store.
- **TopNav.tsx / TopActions.tsx:** Split toolbar into centered nav (Plot/Workflow/Dashboard) and right-aligned action icons (Save/Agent/Settings).
- **WorkspaceTabs.tsx:** Tab bar showing "Pane 1" + [+]. Click to switch, double-click to rename, × to delete.
- **Resize handles:** 4px absolute-positioned separators on ProjectBrowserDock (right edge) and PropertiesDock (left edge).
- **CrossplotEngine null guard:** `resize()` now checks `if (!this.app) return` before accessing renderer.
- **CSS overrides:** flexlayout-react dark theme (#0F1117 backgrounds, #1E2530 splitters, #3B82F6 highlights).
- **Removed:** react-mosaic-component, DocumentPane, DocumentRenderer, DocumentTabBar, PaneToolbar, DocumentPaneLaunchButtons, CanvasPropertiesWrapper, useAppKeyboardShortcuts, workspaceStore.types.ts, Toolbar.tsx (replaced by TopNav+TopActions).

## Files Created
- `src/renderer/components/DockingLayout.tsx` — flexlayout-react Layout wrapper with factory
- `src/renderer/components/WorkspaceTabs.tsx` — Pane tab bar with create/rename/delete
- `src/renderer/components/TopNav.tsx` — Centered nav: Plot/Workflow/Dashboard
- `src/renderer/components/TopActions.tsx` — Right-aligned icons: Save/Agent/Settings

## Files Deleted
- `src/renderer/components/DocumentPane.tsx` — Replaced by flexlayout tabs
- `src/renderer/components/DocumentRenderer.tsx` — Replaced by factory in DockingLayout
- `src/renderer/components/DocumentTabBar.tsx` — Replaced by flexlayout tab strip
- `src/renderer/components/PaneToolbar.tsx` — Replaced by flexlayout toolbar
- `src/renderer/components/DocumentPaneLaunchButtons.tsx` — Orphaned
- `src/renderer/components/CanvasPropertiesWrapper.tsx` — Orphaned
- `src/renderer/hooks/useAppKeyboardShortcuts.ts` — Orphaned
- `src/renderer/stores/workspaceStore.types.ts` — Types inline in workspaceStore.ts
- `src/renderer/features/app/components/Toolbar.tsx` — Replaced by TopNav + TopActions

## Files Modified
- `src/renderer/stores/workspaceStore.ts` — Default pane on init, version 6, `window.__workspaceStore` debug
- `src/renderer/components/AppShell.tsx` — TopNav + TopActions layout
- `src/renderer/components/ProjectBrowserDock.tsx` — 4px absolute resize handle
- `src/renderer/components/PropertiesDock.tsx` — 4px absolute resize handle
- `src/renderer/components/PropertiesDockContent.tsx` — Reads active tab from flexlayout model
- `src/renderer/index.css` — flexlayout-react theme overrides
- `src/renderer/App.tsx` — Removed `useAppKeyboardShortcuts` import
- `src/renderer/plots/well_canvas/WellCanvasProperties.tsx` — Simplified stub
- `src/renderer/features/canvas-engine/CrossplotEngine.ts` — Null guard on `resize()`
- `package.json` — Removed react-mosaic-component, added flexlayout-react

## Last Committed
- "fix: remove classNameMapper breaking flexlayout CSS"

## Next Steps
- **Crossplot state persistence:** Crossplot config lives in flexlayout tab `config` — verify it survives app restart.
- **Properties panel per plot type:** WellCanvasProperties and CrossplotProperties are minimal stubs — wire up real property panels.
- **Drag canvas from ProjectBrowser:** Update canvas drag handler to call `openPlotInWorkspace('well_canvas')`.
- **Remove debug logs from TopNav:** `[plot]` console.logs in `handleOpenPlot` should be removed once confirmed working.

## Warnings
- **Depth Precision:** Always use `round(depth, 4)` when parsing or comparing depths.
- **Composite Key Format:** `well_id|depth` — do not change separator.
- **API route split:** Project item deletion routes moved to `api/project_items.py`.
- **DocumentType is `string`** — loses compile-time exhaustiveness checks.
- **flexlayout-react uses `dark.css`** — imported in DockingLayout.tsx.
- **Persist key:** `clastos-workspace-v2` with version 6. Old persisted state will be reset.
