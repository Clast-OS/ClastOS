# ClastOS Handoff — flexlayout-react Docking Workspace

**Last agent:** opencode (default pane initialization on startup)
**Date:** 2026-04-03

## Completed (latest session)
- **Default pane on startup:** Store now initializes with one workspace (`pane-default`, named "Pane 1") and `activeWorkspaceId` set to it. Persist version bumped to 5 with `migrate` that resets to defaults. Added `window.__workspaceStore` for DevTools debugging.

## Completed (previous sessions)
- **Replaced react-mosaic-component with flexlayout-react:** Full docking workspace with drag-to-split, tabs within panels, resizable splitters, and JSON serialization.
- **workspaceStore rewrite:** New store with `Workspace[]` array, `activeWorkspaceId`, `createWorkspace`, `deleteWorkspace`, `renameWorkspace`, `duplicateWorkspace`, `openPlotInWorkspace`. Each workspace has its own `IJsonModel` layout persisted via electron-store.
- **DockingLayout.tsx:** Wraps flexlayout-react `Layout` component. Factory function resolves plot types from `PLOT_REGISTRY` and renders the appropriate component.
- **TopNav.tsx / TopActions.tsx:** Split toolbar into centered nav (Plot/Workflow/Dashboard) and right-aligned action icons (Save/Agent/Settings).
- **WorkspaceTabs.tsx:** Tab bar showing "Pane 1" + [+]. Click to switch, double-click to rename, × to delete.
- **Resize handles:** 4px absolute-positioned separators on ProjectBrowserDock (right edge) and PropertiesDock (left edge).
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
- `src/renderer/stores/workspaceStore.ts` — Default pane on init, version 5, `window.__workspaceStore` debug
- `src/renderer/components/AppShell.tsx` — TopNav + TopActions layout
- `src/renderer/components/ProjectBrowserDock.tsx` — 4px absolute resize handle
- `src/renderer/components/PropertiesDock.tsx` — 4px absolute resize handle
- `src/renderer/components/PropertiesDockContent.tsx` — Reads active tab from flexlayout model
- `src/renderer/index.css` — flexlayout-react theme overrides
- `src/renderer/App.tsx` — Removed `useAppKeyboardShortcuts` import
- `src/renderer/plots/well_canvas/WellCanvasProperties.tsx` — Simplified stub
- `package.json` — Removed react-mosaic-component, added flexlayout-react

## Last Committed
- "fix: initialize workspace store with default pane on startup"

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
- **flexlayout-react uses `light.css`** — imported in DockingLayout.tsx, then overridden by dark CSS in index.css.
- **Persist key:** `clastos-workspace-v2` with version 5. Old persisted state will be reset.
