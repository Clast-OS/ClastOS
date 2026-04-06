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
- Fixed lock-screen / renderer-resume project loss by restoring the active project from stored `currentProjectPath` before the app decides to show the open/create-project screen.
- Persisted plot instances across renderer reloads and gated `usePlotInstance` on hydration so `Well Canvas`, `Crossplot`, and `Workflow` tabs keep their document identity after wake.
- Refactored workflow definitions toward explicit categories and configurable node metadata, so workflow-native nodes and plot-backed nodes now share one registry model.
- Added explicit workflow chain nodes for a non-hidden petrophysics flow: `Well Context`, `Curve Selector`, `Vshale Linear`, `Curve Output`, and `Canvas View`.
- Replaced the static workflow properties dock with a schema-driven node editor, including auto-binding suggestions from project-browser curves and editable output write policy.
- Updated workflow cards/palette/validator to use the unified workflow registry and paired port-row renderer.

Next:
- Build PROMPT 3: execution engine that consumes `getEagerStaleNodes`, writes outputs, and manages node canvas open/close behavior.
- Connect the new explicit workflow nodes (`Well Context`, `Curve Selector`, `Curve Output`, `Canvas View`) to real backend execution and canvas materialization.
- Decide whether the workflow should stay as one global list or become document-scoped before multi-workflow documents are introduced.
- Add workflow clear/reset behavior and canvas-space niceties (selection actions, empty-state hints, better drop-to-flow coordinates after pan/zoom).
- Clean the existing repo-wide lint failure in the canvas hooks area (`react-hooks/exhaustive-deps` inline disable comments).

Warnings:
- `npm run lint` still fails on two pre-existing files unrelated to this workflow change: `src/renderer/features/canvas/hooks/useCanvasEngine/engineInit.ts` and `src/renderer/features/canvas/hooks/useCanvasMountEffects.ts`.
- Workflow now opens from the dedicated top-nav `Workflow` button and is intentionally hidden from the `Plot` dropdown, but it still relies on the internal `WorkflowPlot` registration so workspace tabs can render it.
- Workflow tabs are now document-bound inside the renderer session via `usePlotInstance`, but the persisted workflow store still accumulates workflows over time because there is no document close cleanup yet.
- Node sizing now uses persisted `widthPx` with inheritance from the last resized node; the UI control only changes width, not height or auto-layout spacing.
- The current worktree still contains uncommitted in-progress workflow foundation refactors beyond the lock-screen fix, so avoid assuming `HANDOFF.md` fully matches `git status` until those changes are either reviewed or committed.
