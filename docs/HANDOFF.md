# ClastOS Handoff — User Node Saved Curves Missing In Canvas

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Traced the missing-canvas-curve bug to overwritten user-node outputs changing `curve_id` while existing Well Canvas tracks still pointed at the old id
- Extended `backend/services/user_nodes/persist.py` so persisted curve responses now include `replaced_curve_id` when `on_conflict=overwrite` deactivates a prior curve version
- Updated `src/renderer/features/user-nodes/userNodeProjectRefresh.ts` to remap any matching canvas curve refs from `replaced_curve_id` to the new `curve_id` before the project/browser refresh event fires
- Added renderer coverage for the canvas ref retargeting path and backend coverage proving overwrite persists return the replaced curve id

## Verification

- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `python -m pytest backend/tests/ -v -q`

## Next

- Re-run a user node with `Run & Save` against a curve that is already displayed on a Well Canvas and confirm the existing canvas track now updates instead of disappearing
- If saved curves still fail to appear in a brand-new track, inspect the drag/drop color/defaults path next; the overwrite-remap case is now covered

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
