# ClastOS Handoff — User Node Preview Row Alignment

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Standardized the generic user-node preview row layout so data cells line up with their headers across endpoint-style and scope-style Models tables
- `UserNodeEndpointPreviewRows` now uses equal-width `repeat(..., minmax(0, 1fr))` columns with a shared gap so the spacing between columns stays uniform
- `UserNodeScopePreview` now uses the same equal-width grid pattern and explicit left alignment for all headers and values
- Removed the extra horizontal inset from shared endpoint value and method buttons so row values start on the same left edge as their column headers
- `UserNodeMethodOverrideCell` now humanizes fallback method ids like `linear` to `Linear` when a user node does not provide a custom `methods[]` label
- Added renderer coverage proving generic user-node endpoint rows still render the fallback method label in the expected UI format

## Verification

- `npm run test -- --run src/renderer/workflow/components/UserNodeEndpointPreview.test.tsx src/renderer/workflow/components/UserNodeWorkflowProperties.test.tsx`
- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `python -m pytest backend/tests/ -v -q`

## Next

- If the live app still shows a visual mismatch, compare any remaining first-column offset caused by the override highlight border versus the non-overridden header row
- Consider extracting the equal-width grid style into one shared helper if more workflow tables need the same left-aligned compact layout

## Warnings

- The repo still contains unrelated modified files outside this slice (`src/renderer/views/WorkflowView.tsx`, `src/renderer/workflow/components/VshalePropertiesPanel.tsx`, `src/renderer/workflow/components/WorkflowNodeCard.tsx`, `src/renderer/workflow/components/WorkflowNodePortPairRow.tsx`, `src/renderer/workflow/nodes/vshale.ts`); they were left untouched
- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
