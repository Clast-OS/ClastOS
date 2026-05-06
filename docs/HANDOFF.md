# ClastOS Handoff — Overwritten Curves Rejected By Canvas Metadata Cache

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Traced the remaining overwrite plotting bug to `loadCanvasMetadata.ts` reusing stale per-well `/curves` metadata after a node save changed the active `curve_id`
- Updated `src/renderer/features/canvas/hooks/loadCanvasMetadata.ts` to refetch a well’s curve catalog whenever the canvas asks for a `curve_id` missing from the cached metadata, instead of treating that curve as stale
- Wired `loadCanvasData.ts` to pass the active canvas’ required `curve_id`s into the metadata loader so the cache refresh is targeted to the actual plotted curves
- Added renderer coverage in `loadCanvasMetadata.test.ts` proving overwritten curve ids trigger a catalog refetch while already-known ids still reuse the cache
- The earlier overwrite-remap fix remains in place: persisted node outputs still report `replaced_curve_id`, and `userNodeProjectRefresh.ts` still retargets existing canvas refs before refresh

## Verification

- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `python -m pytest backend/tests/ -v -q`

## Next

- Re-run a user node with `Run & Save`, then drag the overwritten curve from the Project Browser into a fresh Well Canvas track and confirm it now renders immediately
- If a saved curve still appears in the browser but renders blank, inspect the drag/drop fallback color path next; the stale metadata rejection path is now covered

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
