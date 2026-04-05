Last agent: Codex

Completed:
- Installed `@xyflow/react` and replaced the workflow placeholder with a React Flow graph canvas in `src/renderer/views/WorkflowView.tsx`.
- Added workflow UI components under `src/renderer/workflow/components/`: `WorkflowNodeCard.tsx`, `WorkflowNodePortRow.tsx`, `WorkflowNodePalette.tsx`, and `WorkflowToolbar.tsx`.
- Wired workflow node selection into the properties dock through `src/renderer/properties/PropertiesRouter.tsx` and upgraded `src/renderer/plots/workflow/WorkflowProperties.tsx` to show node type, status, and execution mode.
- Split `src/renderer/components/TopNav.tsx` by extracting `src/renderer/components/TopNavPlotMenu.tsx`, then moved Workflow access to the dedicated `Workflow` nav item while hiding Workflow from `Plot` menu groupings.
- Added React Flow dark-theme overrides in `src/renderer/index.css`.
- Added `src/renderer/views/WorkflowView.test.tsx`; frontend tests are now 31 passing.

Next:
- Build PROMPT 3: execution engine that consumes `getEagerStaleNodes`, writes outputs, and manages node canvas open/close behavior.
- Add richer workflow node registrations beyond plot-backed nodes so the palette is not limited to `Well Canvas` and `Crossplot`.
- Decide whether the workflow should stay as one global list or become document-scoped before multi-workflow documents are introduced.
- Add node delete/clear behavior and canvas-space niceties (selection actions, empty-state hints, better drop-to-flow coordinates after pan/zoom).
- Clean the existing repo-wide lint failure in the canvas hooks area (`react-hooks/exhaustive-deps` inline disable comments).

Warnings:
- `npm run lint` still fails on two pre-existing files unrelated to this workflow change: `src/renderer/features/canvas/hooks/useCanvasEngine/engineInit.ts` and `src/renderer/features/canvas/hooks/useCanvasMountEffects.ts`.
- Workflow now opens from the dedicated top-nav `Workflow` button and is intentionally hidden from the `Plot` dropdown, but it still relies on the internal `WorkflowPlot` registration so workspace tabs can render it.
- `WorkflowView` currently creates `Workflow 1` only when the persisted store has zero workflows; it is not yet document-scoped.
