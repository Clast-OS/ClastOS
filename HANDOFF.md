Last agent: Codex

Completed:
- Installed `@xyflow/react` and replaced the workflow placeholder with a React Flow graph canvas in `src/renderer/views/WorkflowView.tsx`.
- Added workflow UI components under `src/renderer/workflow/components/`: `WorkflowNodeCard.tsx`, `WorkflowNodePortRow.tsx`, `WorkflowNodePalette.tsx`, and `WorkflowToolbar.tsx`.
- Wired workflow node selection into the properties dock through `src/renderer/properties/PropertiesRouter.tsx` and upgraded `src/renderer/plots/workflow/WorkflowProperties.tsx` to show node type, status, and execution mode.
- Split `src/renderer/components/TopNav.tsx` by extracting `src/renderer/components/TopNavPlotMenu.tsx`, then moved Workflow access to the dedicated `Workflow` nav item while hiding Workflow from `Plot` menu groupings.
- Added React Flow dark-theme overrides in `src/renderer/index.css`.
- Added `src/renderer/views/WorkflowView.test.tsx`; frontend tests are now 31 passing.
- Fixed workflow view startup scoping so a new workflow tab binds to its own workflow instead of inheriting the previously active persisted workflow.
- Added `well` to `WellCanvasPlot.node.outputs`, so `Well Canvas` can now connect directly to `Crossplot` on the well port.
- Cleaned up workflow node port rendering into a two-line name/type layout with separated input/output sections to stop the text overlap shown in the screenshot.
- Added validator coverage for `well_canvas -> crossplot` connection; frontend tests are now 32 passing.
- Fixed React Flow node deletion syncing so deleting selected nodes removes them from the Zustand workflow store instead of letting them reappear on the next render.
- Added workflow node sizing as a stored `widthPercent`, with a recommended default width of `24%` of the available workflow canvas and inline `-` / `+` node controls for adjustment.
- New workflow nodes now inherit the last size used in that workflow, whether it is the default size or a user-adjusted size.
- Added workflow store coverage for node-width inheritance; frontend tests are now 33 passing.

Next:
- Build PROMPT 3: execution engine that consumes `getEagerStaleNodes`, writes outputs, and manages node canvas open/close behavior.
- Add richer workflow node registrations beyond plot-backed nodes so the palette is not limited to `Well Canvas` and `Crossplot`.
- Decide whether the workflow should stay as one global list or become document-scoped before multi-workflow documents are introduced.
- Add workflow clear/reset behavior and canvas-space niceties (selection actions, empty-state hints, better drop-to-flow coordinates after pan/zoom).
- Clean the existing repo-wide lint failure in the canvas hooks area (`react-hooks/exhaustive-deps` inline disable comments).

Warnings:
- `npm run lint` still fails on two pre-existing files unrelated to this workflow change: `src/renderer/features/canvas/hooks/useCanvasEngine/engineInit.ts` and `src/renderer/features/canvas/hooks/useCanvasMountEffects.ts`.
- Workflow now opens from the dedicated top-nav `Workflow` button and is intentionally hidden from the `Plot` dropdown, but it still relies on the internal `WorkflowPlot` registration so workspace tabs can render it.
- Workflow tabs are now document-bound inside the renderer session via `usePlotInstance`, but the persisted workflow store still accumulates workflows over time because there is no document close cleanup yet.
- Node sizing is stored per workflow node as a percentage and currently clamps to `18%` through `36%`; the UI control only changes width, not height or auto-layout spacing.
