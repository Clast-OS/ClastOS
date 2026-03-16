Last agent: Antigravity
Completed:
  - Fixed Engine initialization: Canvas container now renders persistently, ensuring `CrossplotEngine` initializes on mount.
  - Resolved Infinite Render Loop: Optimized `PlotCanvas` component structure and store subscriptions to prevent redundant updates.
  - Fixed Axis display: Fields show curve names (e.g., "NEU") while using UUIDs internally for API calls.
  - Fixed Canvas rendering: Scatter plot re-renders correctly after data loads by using stable Map instances and reactive effects.
  - Initialized backendPort: Fixed silent fetch failures by ensuring `backendPort` is resolved in `App.tsx` upon startup.
  - Unified drag-and-drop: Dropping wells or curves updates UI and fetches data immediately.
Next:
  - Implement full backend integration for `DisplayPanel` (point size, opacity, color ramp).
  - Wire `ReferenceLinesPanel` to the mineral lines registry.
  - Fix legacy type errors in `WellCanvasView.tsx` (16 errors).
Warnings:
  - `WellCanvasView.tsx` has 16 pre-existing errors related to `CanvasStore` signature changes from previous sprints.
  - All temporary debug logs have been removed from `PlotCanvas.tsx` and `crossplotStore.ts`.
