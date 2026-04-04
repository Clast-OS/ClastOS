# ClastOS Handoff — No Auto-Canvas, Pane Switch Preserves Curves

**Last agent:** opencode (fix curve drop from scratch)
**Date:** 2026-04-04

## Completed (latest session)
- **Fix curve drop from scratch:** Added `useCanvasDragDrop` hooks to empty state in `WellCanvasView.tsx`. When no canvas exists, the empty state now has drag/drop handlers attached so users can drop curves to create a new canvas automatically.

## Completed (previous sessions)
- **No auto-canvas on startup:** Removed `get().createCanvas(nextDefaultCanvasName([]))` from `canvasPersistenceLoad.ts` and `loadCanvasesFromDB`. App opens with empty workspace — no canvas created automatically. WellCanvasView shows empty state hint text when no canvas exists.
- **Pane switch preserves curves:** Removed `destroyInstance` cleanup from `usePlotInstance.ts` useEffect. Instances persist in memory while the app runs, preventing curve data loss when switching between panes.
- **canvasId no longer auto-fallbacks:** `canvasId` is now `instance?.canvasId ?? null` — no automatic fallback to first canvas. Empty state shown when no canvas is assigned.
- **DockingLayout render loop fix:** `useMemo` dependency changed to `[workspace?.id]` only.
- **Properties system:** `PropertiesContext` types, `PropertiesRouter`, `PlaceholderProperties`, `propertiesStore`.
- **Removed autosave:** All auto-save triggers removed. Manual save only (Cmd+S / 💾).
- **Replaced react-mosaic-component with flexlayout-react:** Full docking workspace.
- **Plot instance isolation:** Each plot tab has independent state via `plotInstanceStore`.

## Files Modified
- `src/renderer/views/WellCanvasView.tsx` — Added drag/drop handlers to empty state, created refs at top level for engine/metadata

## Last Committed
- "fix: no auto-canvas, new canvas works, pane switch preserves curves"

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
