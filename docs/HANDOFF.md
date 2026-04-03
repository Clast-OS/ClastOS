# ClastOS Handoff — flexlayout-react Docking Workspace

**Last agent:** opencode (flexlayout-react migration, named workspaces)
**Date:** 2026-04-03

## Completed (latest session)
- **Replaced react-mosaic-component with flexlayout-react:** Full docking workspace with drag-to-split, tabs within panels, resizable splitters, and JSON serialization.
- **workspaceStore rewrite:** New store with `Workspace[]` array, `activeWorkspaceId`, `createWorkspace`, `deleteWorkspace`, `renameWorkspace`, `duplicateWorkspace`, `openPlotInWorkspace`. Each workspace has its own `IJsonModel` layout persisted via electron-store.
- **DockingLayout.tsx:** Wraps flexlayout-react `Layout` component. Factory function resolves plot types from `PLOT_REGISTRY` and renders the appropriate component. Saves layout back to store on every change.
- **WorkspaceTabs.tsx:** Horizontal tab bar in top bar. Click to switch, double-click to rename inline, × to delete, + to create new workspace.
- **AppShell.tsx:** Replaced react-mosaic with DockingLayout. Top bar now contains Toolbar (left) + WorkspaceTabs (right).
- **Toolbar.tsx:** Plot menu now calls `openPlotInWorkspace(plotType)` instead of `openDocument()`.
- **PropertiesDockContent.tsx:** Reads active tab from flexlayout-react model to determine which properties panel to show.
- **CSS overrides:** flexlayout-react dark theme matches ClastOS design (#0F1117 backgrounds, #1E2530 splitters, #3B82F6 highlights).
- **Removed:** react-mosaic-component, DocumentPane, DocumentRenderer, DocumentTabBar, PaneToolbar, DocumentPaneLaunchButtons, CanvasPropertiesWrapper, useAppKeyboardShortcuts, workspaceStore.types.ts. All orphaned.

## Files Created
- `src/renderer/components/DockingLayout.tsx` — flexlayout-react Layout wrapper with factory
- `src/renderer/components/WorkspaceTabs.tsx` — Workspace tab bar with create/rename/delete

## Files Deleted
- `src/renderer/components/DocumentPane.tsx` — Replaced by flexlayout tabs
- `src/renderer/components/DocumentRenderer.tsx` — Replaced by factory in DockingLayout
- `src/renderer/components/DocumentTabBar.tsx` — Replaced by flexlayout tab strip
- `src/renderer/components/PaneToolbar.tsx` — Replaced by flexlayout toolbar
- `src/renderer/components/DocumentPaneLaunchButtons.tsx` — Orphaned
- `src/renderer/components/CanvasPropertiesWrapper.tsx` — Orphaned
- `src/renderer/hooks/useAppKeyboardShortcuts.ts` — Orphaned (referenced old store)
- `src/renderer/stores/workspaceStore.types.ts` — Types now inline in workspaceStore.ts

## Files Modified
- `src/renderer/stores/workspaceStore.ts` — Complete rewrite for flexlayout-react workspace model
- `src/renderer/components/AppShell.tsx` — Replaced mosaic with DockingLayout, added WorkspaceTabs
- `src/renderer/features/app/components/Toolbar.tsx` — Uses `openPlotInWorkspace` from registry
- `src/renderer/components/PropertiesDockContent.tsx` — Reads active tab from flexlayout model
- `src/renderer/index.css` — flexlayout-react theme overrides (replaced mosaic overrides)
- `src/renderer/App.tsx` — Removed `useAppKeyboardShortcuts` import
- `src/renderer/plots/well_canvas/WellCanvasProperties.tsx` — Simplified (CanvasPropertiesWrapper deleted)
- `package.json` — Removed react-mosaic-component, added flexlayout-react

## Last Committed
- "feat: flexlayout-react docking workspace, named workspaces, drag-to-split panels"

## Next Steps
- **Default workspace on project open:** When a project opens and no workspaces exist, create a default empty workspace automatically.
- **Crossplot state persistence:** Crossplot config lives in flexlayout tab `config` — verify it survives app restart.
- **Properties panel per plot type:** WellCanvasProperties and CrossplotProperties are minimal stubs — wire up real property panels.
- **Drag canvas from ProjectBrowser:** Update canvas drag handler to call `openPlotInWorkspace('well_canvas')` instead of old `openDocument`.

## Warnings
- **Depth Precision:** Always use `round(depth, 4)` when parsing or comparing depths.
- **Composite Key Format:** `well_id|depth` — do not change separator.
- **API route split:** Project item deletion routes moved to `api/project_items.py`.
- **DocumentType is `string`** — loses compile-time exhaustiveness checks.
- **flexlayout-react uses `light.css`** — imported in DockingLayout.tsx, then overridden by our dark CSS in index.css. If any light theme leaks through, add more overrides.
