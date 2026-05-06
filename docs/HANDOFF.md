# ClastOS Handoff — SP Endpoint Dropdown Persistence

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Fixed the generic user-node endpoint editor so SP-style endpoint dropdown changes are written into `config.params` as one merged patch instead of a series of stale per-key writes
- This resolves the failure where `SP clean zone` / `SP shale zone` source selections would not persist reliably and their associated numeric values would drift or stay stale
- `UserNodeEndpointPreview` now emits one atomic patch for source/manual/value updates and for `endpoint_overrides` history writes
- `UserNodeWorkflowProperties` now applies endpoint preview updates through a batched `params` merge path while leaving single-field param edits unchanged
- Added renderer regression coverage that exercises SP clean/shale endpoint dropdown changes and asserts the updated source/value state is stored in workflow node `config.params`

## Verification

- `npm run test -- --run src/renderer/workflow/components/UserNodeEndpointPreview.test.tsx`
- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `python -m pytest backend/tests/ -v -q`

## Next

- If the SP user node still shows stale values in the live app, inspect the parent workflow properties router to confirm the selected node `config` prop is always sourced from the latest store snapshot after `updateNodeConfig`
- Consider consolidating the single-field and batched param update helpers so future endpoint-style controls cannot regress into stale-closure writes

## Warnings

- The repo still contains unrelated modified files outside this slice (`src/renderer/views/WorkflowView.tsx`, `src/renderer/workflow/components/VshalePropertiesPanel.tsx`, `src/renderer/workflow/components/WorkflowNodeCard.tsx`, `src/renderer/workflow/components/WorkflowNodePortPairRow.tsx`, `src/renderer/workflow/nodes/vshale.ts`); they were left untouched
- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
