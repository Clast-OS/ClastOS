# ClastOS Handoff — Workflow Curve Overwrite Enforces One Active Name Per Well

**Last agent:** Codex
**Date:** 2026-05-07

## Completed

- Fixed workflow curve overwrite lineage so active curve conflicts are resolved by `well_id + curve_name`, not only by `dataset_id + curve_name`
- On overwrite, all active same-well/same-name workflow outputs are soft-deactivated before the replacement curve is inserted, leaving one active `VSH_SP` in the database and Project Browser after rerun
- Persisted outputs now carry `replaced_curve_ids` so already-open canvas tracks can retarget every retired duplicate id to the new curve
- Added regression coverage for duplicate same-well curve names across datasets and multi-id canvas remapping

## Verification

- `python -m pytest backend/tests/test_workflow_curve_output_overwrite.py backend/tests/test_user_nodes_persist.py -q`
- `npm run test --silent -- src/renderer/features/user-nodes/userNodeProjectRefresh.test.ts`
- `python -m pytest backend/tests/ -v -q`
- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent` still fails only in the existing canvas hook path noted below

## Next

- Run the affected `VSH_SP` node once more in the real project to retire the existing duplicate active curves
- Confirm Project Browser shows one active `VSH_SP` under the well and existing canvas tracks retarget to the new curve id

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
- Full `npm run test --silent` is still expected to fail in the existing canvas hook path until the unrelated `useCanvasData.ts:67` `.catch` issue is addressed
