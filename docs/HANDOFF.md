# ClastOS Handoff — Well Canvas Auto-Refresh Reloads Curve Data

**Last agent:** Codex
**Date:** 2026-05-07

## Completed

- Fixed the remaining Well Canvas stale-refresh path in `src/renderer/features/canvas/hooks/useCanvasData.ts`
- `clastos:well-loaded` now clears cached curve payloads, cached metadata, cached depth ranges, and cached missing-curve ids before triggering a dedicated reload token
- The canvas data-loading effect now depends on that reload token, so a workflow or node rerun refetches curve data even when the canvas structure and `curve_id` references do not change
- Extracted cache invalidation into `src/renderer/features/canvas/hooks/loadCanvasData.ts` via `resetCanvasDataCache()`
- Removed the extra manual `clastos:well-loaded` dispatch from `src/renderer/features/user-nodes/userNodeProjectRefresh.ts` because `refreshProjectBrowser()` already emits that event
- Added `src/renderer/features/canvas/hooks/useCanvasData.test.tsx` to prove a well refresh event reloads cached plotted curves

## Verification

- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `python -m pytest backend/tests/ -v -q`

## Next

- Re-run a node or workflow that overwrites a curve already plotted on Well Canvas and confirm the visible trace updates immediately without reopening the canvas
- If the user still sees stale visuals after this change, inspect whether the Pixi engine retains derived render state between `setCanvas()` calls

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
- Full backend pytest passed with existing deprecation and thread-warning noise unrelated to this change
