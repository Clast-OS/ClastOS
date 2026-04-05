# ClastOS Handoff — Hooks Order Fixed in WellCanvasView

**Last agent:** opencode (hooks order fix)
**Date:** 2026-04-05

## Completed (latest session)
- **Fixed Rules of Hooks violation in WellCanvasView:** Moved the conditional `if (!canvasId) return <EmptyStateWithDrop />` to AFTER all hooks are called. Previously it was between `useEffect` and `useCanvasData`, causing React to detect a change in hook order between renders. All sub-hooks (`useCanvasData`, `useCanvasViewport`, `useCanvasEngine`, `useCurveFill`, `useBaselineDrag`, `useTrackReorder`, `useCanvasCallbacks`, `useCanvasKeyboard`, `useContextMenuHandlers`, etc.) were verified to handle `null` `activeCanvas`/`activeCanvasId` gracefully with internal null guards.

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
- `src/renderer/views/WellCanvasView.tsx` — Conditional return moved after all hooks

## Last Committed
- "fix: hooks order in WellCanvasView, all hooks before conditional return"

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
