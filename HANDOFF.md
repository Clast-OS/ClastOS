Last agent: Codex

Completed:
- Added the workflow engine foundation types in `src/renderer/workflow/types.ts` for execution modes, node status, edges, output config, canvas templates/state, workflow nodes, and execution results.
- Added `src/renderer/stores/workflowStore.ts` with persisted pure Zustand actions for workflow CRUD, node/edge updates, stale propagation, topological sort, and selector-safe window exposure.
- Added `src/renderer/workflow/connectionValidator.ts` plus workflow node coverage (`well_source`) so typed connection validation works for real workflow node registrations.
- Added workflow plot registration and placeholder files: `src/renderer/plots/workflow/index.ts`, `src/renderer/plots/workflow/WorkflowProperties.tsx`, and updated `src/renderer/views/WorkflowView.tsx`.
- Updated plot contracts/registry for `defaultCanvasTemplate` and registered the new Workflow plot.
- Added frontend tests for workflow store defaults/topology and connection validation.
- Added Product Bible decisions D-200, D-201, D-202, and D-203.

Next:
- Build PROMPT 2: workflow editor shell and node layout/UI on top of the new types/store, without changing the data model.
- Build PROMPT 3: execution engine that consumes `getEagerStaleNodes`, writes outputs, and manages node canvas open/close behavior.
- Decide whether the workflow should stay as one global list or become document-scoped before multi-workflow documents are introduced.
- Clean the existing repo-wide lint failure in the canvas hooks area (`react-hooks/exhaustive-deps` inline disable comments).

Warnings:
- `npm run lint` still fails on two pre-existing files unrelated to this workflow change: `src/renderer/features/canvas/hooks/useCanvasEngine/engineInit.ts` and `src/renderer/features/canvas/hooks/useCanvasMountEffects.ts`.
- `src/renderer/workflow/nodes/` was already untracked at session start; this work now depends on that local node registry and adds `well_source.ts` alongside it.
- `WorkflowView` currently creates `Workflow 1` only when the persisted store has zero workflows; it is not yet document-scoped.
