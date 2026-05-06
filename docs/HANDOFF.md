# ClastOS Handoff — Canvas Properties Hook-Order Crash

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Fixed the `CanvasPropertiesPanel` React crash caused by rendering fewer hooks after the panel switched from a valid curve/track selection into its fallback debug state
- Moved the fill-action `useMemo` above the fallback early return so the component executes the same hook set on every render
- Tightened `CanvasPropertiesPanel.tsx` to 79 lines so the touched file now fits the repo’s 80-line rule without changing panel behavior
- Kept the existing fallback debug panel intact, so unresolved track/curve selections still surface context details instead of silently rendering nothing
- Added a browser-environment guard in `userNodeProjectRefresh.ts` so renderer tests no longer throw on `window.dispatchEvent` outside jsdom

## Verification

- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `python -m pytest backend/tests/ -v -q`

## Next

- Re-open a canvas curve or track properties panel in the running app and confirm the crash no longer reproduces when selection is cleared or changes rapidly
- If another hook-order error appears, inspect the next panel in the properties router for hooks declared after guard returns

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
