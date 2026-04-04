# ClastOS Handoff — Properties System

**Last agent:** opencode (properties router, context store, inventory)
**Date:** 2026-04-03

## Completed (latest session)
- **Properties system:** Created `src/renderer/properties/` with `PropertiesContext` types, `PropertiesRouter`, `PlaceholderProperties` component, and `PROPERTIES_INVENTORY.md` audit.
- **propertiesStore:** New global store (`src/renderer/stores/propertiesStore.ts`) with `context`, `setContext`, `clearContext`. All selectable items route through this.
- **PropertiesDockContent:** Replaced old logic with `PropertiesRouter` that reads from `propertiesStore`.
- **WellCanvasView curve/track selection:** Engine init now calls `setContext` when curves or tracks are selected, and `clearContext` when deselected.
- **ProjectBrowser item clicks:** Well, dataset, and curve inspect actions now call `setContext` with appropriate context type.
- **PlaceholderProperties:** Shows context type + JSON dump for any item without a real properties panel — development scaffold.

## Completed (previous sessions)
- **Canvas loading after instance isolation:** WellCanvasView auto-loads first canvas from DB when `canvasId` is null.
- **Absolute container for flexlayout:** DockingLayout uses `position: absolute; inset: 0`.
- **Persist version → 6:** Clears stale tabs, resets to empty "Pane 1".
- **DockingLayout hooks order:** All hooks before conditional returns. Model rebuilds on tab structure change.
- **Default pane on startup:** Store initializes with `pane-default`, `activeWorkspaceId` set.
- **Replaced react-mosaic-component with flexlayout-react:** Full docking workspace.
- **workspaceStore rewrite:** `Workspace[]` array, `openPlotInWorkspace`, etc.
- **TopNav.tsx / TopActions.tsx:** Centered nav + right-aligned icons.
- **WorkspaceTabs.tsx:** Pane tab bar with create/rename/delete.
- **Resize handles:** 4px absolute separators.
- **CrossplotEngine null guard:** `resize()` checks `this.app?.renderer`.
- **Removed autosave:** All auto-save triggers removed. Manual save only (Cmd+S / 💾).
- **Canvas engine waits for dimensions:** `requestAnimationFrame` retry until container has non-zero size.
- **Canvas POST payload includes `canvas_id`:** Fixed 422 on create.
- **Save on unmount:** WellCanvasView saves canvas when tab closes.
- **Wheel zoom uses native listener:** `addEventListener('wheel', ..., { passive: false })`.
- **Plot instance isolation:** Each plot tab has independent state via `plotInstanceStore`.

## Files Created
- `src/renderer/properties/types.ts` — `PropertiesContext` union type
- `src/renderer/properties/PropertiesRouter.tsx` — Routes context to correct panel
- `src/renderer/properties/panels/PlaceholderProperties.tsx` — Placeholder for unimplemented panels
- `src/renderer/properties/PROPERTIES_INVENTORY.md` — Full audit of properties status
- `src/renderer/stores/propertiesStore.ts` — Global properties context store

## Files Modified
- `src/renderer/components/PropertiesDockContent.tsx` — Uses `PropertiesRouter`
- `src/renderer/features/canvas/hooks/useCanvasEngine/engineInit.ts` — Calls `setContext` on curve/track select
- `src/renderer/features/project-browser/hooks/useProjectBrowserInspectActions.ts` — Calls `setContext` on well/dataset/curve inspect

## Last Committed
- "feat: properties system with router, context store, full inventory audit"

## Next Steps
- **Implement real properties panels:** Move existing `PropertiesPanel` (curve/track/shading) into the properties system as routed panels.
- **Crossplot state persistence:** Crossplot config in flexlayout tab `config` — verify survives app restart.
- **Drag canvas from ProjectBrowser:** Update canvas drag handler to call `openPlotInWorkspace('well_canvas')`.

## Warnings
- **Depth Precision:** Always use `round(depth, 4)`.
- **Composite Key Format:** `well_id|depth` — do not change separator.
- **API route split:** Project item deletion routes moved to `api/project_items.py`.
- **DocumentType is `string`** — loses compile-time exhaustiveness checks.
- **flexlayout-react uses `dark.css`** — imported in DockingLayout.tsx.
- **Persist key:** `clastos-workspace-v2` with version 6.
