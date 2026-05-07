# ClastOS Handoff — Workflow Reruns Now Refresh Canvas Curves

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Extended the shared workflow curve-output service so overwrite saves now surface `replaced_curve_id` for workflow reruns, not just the user-node persist API
- Updated `runWorkflow.ts` to collect persisted curve outputs from successful workflow node reruns and route them through the same project/canvas refresh helper used by user-node Run & Save
- Generalized `userNodeProjectRefresh.ts` so the persisted-curve refresh/remap path can be reused by both standalone user-node runs and workflow reruns
- Added backend coverage proving workflow overwrite runs return `replaced_curve_id`
- Added renderer coverage proving a workflow rerun remaps an already-plotted overwritten curve before the refresh event fan-out
- The earlier stale-metadata fix remains in place: `loadCanvasMetadata.ts` still refreshes a well’s `/curves` catalog whenever the active canvas references a missing cached `curve_id`

## Verification

- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `python -m pytest backend/tests/ -v -q`

## Next

- Re-run a workflow node that overwrites a curve already plotted on Well Canvas and confirm the displayed trace updates without needing to re-open the canvas or drag the curve again
- If a workflow rerun still leaves stale values on screen, inspect whether any canvas rendering path is memoizing curve data by `instanceId` instead of the refreshed `curve_id`

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
