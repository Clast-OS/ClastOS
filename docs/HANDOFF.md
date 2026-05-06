# ClastOS Handoff — User Node Declared Endpoint Params

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Generalized the user-node endpoint preview so contracts with declared min/max-style numeric params such as `SP clean zone` / `SP shale zone` get the inline scope editor without being hard-coded to `gr_min` / `gr_max`
- Generic declared endpoint params now expose 9 source options in the Models tab: `P5`, `P95`, `Min value`, `Max value`, `Mean`, `Median`, `Global P5`, `Global P95`, and `Manual`
- Numeric-only declared endpoint params now seed their source state from the contract default value, so defaults like `-50` / `0` stay manual until the operator chooses a computed source
- Endpoint stats for declared user-node min/max params now resolve from the declared curve input scope (for example `scope: input:sp`) instead of whichever scoped curve row appears first
- User-created endpoint nodes now show inline `Apply filtered`, `Clear filtered`, `Undo`, and `Redo` actions in the Models tab
- Inline user-node endpoint context menus now include the same `Propagate ↑`, `Propagate ↓`, and `Propagate zone` actions used by the built-in Vshale node
- Method overrides in endpoint-style user nodes now use the contract’s declared `methods[]` labels inside the row context menu
- Row override state remains stored in `config.params.endpoint_overrides`, now using the declared param ids for `{param}_source` / `{param}_manual`
- Declared endpoint params and their derived `{param}_source` / `{param}_manual` companions are hidden from the generic parameter grid whenever the dedicated endpoint editor is active
- Generic user-node select controls now humanize endpoint-source values like `global_p5` and `default_150` to match the built-in Vshale wording
- Added renderer coverage for generic declared endpoint params, legacy GR endpoint nodes, row propagation affordances, and filtered bulk apply
- Added renderer coverage proving endpoint previews still use the SP curve even when another scoped curve resolves first

## Verification

- `npm run test -- UserNodeEndpointPreview.test.tsx`
- `npm run test -- UserNodeWorkflowProperties.test.tsx UserNodeEndpointPreview.test.tsx`
- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `cd backend && python -m pytest tests/ -v -q`

## Next

- Decide whether endpoint-style user nodes should receive `endpoint_overrides` as an explicit documented contract field instead of an implicit `params` convention
- Add editor affordances for authoring endpoint-style params and `methods[]` visually
- Decide whether declared endpoint params need first-class contract metadata instead of the current min/clean and max/shale label-id inference

## Warnings

- The repo still contains unrelated modified files outside this slice (`WorkflowView.tsx`, `WorkflowNodeCard.tsx`, `WorkflowNodePortPairRow.tsx`, `VshalePropertiesPanel.tsx`, `nodes/vshale.ts`); they were left untouched
- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
- The generic endpoint preview still reuses the existing Vshale scope-row stats fetch path; it now works for scope-resolved user-node curve inputs, but the helper names remain GR/Vshale-oriented
- Declared endpoint params without `scope: input:<id>` still fall back to the first declared Curve input when choosing which scoped curve drives preview stats
- Backend full tests passed with existing warnings only; no new failures were introduced
