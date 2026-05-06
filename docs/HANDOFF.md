# ClastOS Handoff — User Node Endpoint Overrides

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Added endpoint-style user-node scope editing for contracts that declare `gr_min_source` / `gr_max_source` and for legacy user-created nodes that still only declare numeric `gr_min` / `gr_max`
- User-created endpoint nodes now render dedicated `GR MIN (CLEAN)` and `GR MAX (SHALE)` dropdowns in the Models tab, matching the built-in Vshale control shape
- User-created endpoint nodes now show inline `Apply filtered`, `Clear filtered`, `Undo`, and `Redo` actions in the Models tab
- Inline GR Min / GR Max context menus now include the same `Propagate ↑`, `Propagate ↓`, and `Propagate zone` actions used by the built-in Vshale node
- Method overrides in endpoint-style user nodes now use the contract’s declared `methods[]` labels inside the row context menu
- Row override state is stored in `config.params.endpoint_overrides`, so the fix stays inside the existing user-node params payload
- Legacy `gr_min` / `gr_max` params are now hidden from the generic parameter grid whenever the dedicated endpoint dropdowns are active
- Generic user-node select controls now humanize endpoint-source values like `global_p5` and `default_150` to match the built-in Vshale wording
- Added renderer coverage for endpoint-style user nodes: source labels, legacy dropdown rendering, row propagation affordances, and filtered bulk apply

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
- Consider broadening the inline override preview beyond GR-specific endpoint nodes only if Product Bible guidance is available

## Warnings

- The repo still contains unrelated modified files outside this slice (`WorkflowView.tsx`, `WorkflowNodeCard.tsx`, `WorkflowNodePortPairRow.tsx`, `VshalePropertiesPanel.tsx`, `nodes/vshale.ts`); they were left untouched
- `docs/ProductBible.md` is referenced by AGENTS.md but is absent from this checkout, so no new petrophysics semantics were invented
- Endpoint preview still reuses GR-oriented scope row stats for dropdown-derived values and row propagation
- Backend full tests passed with existing warnings only; no new failures were introduced
