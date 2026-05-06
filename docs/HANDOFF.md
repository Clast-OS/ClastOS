# ClastOS Handoff — User Node Properties

**Last agent:** Codex
**Date:** 2026-05-06

## Completed

- Aligned generic user-node `Models` and `Config` properties with the Vshale properties layout shown in the UI reference
- User-node `Models` now renders a single bordered module card with uppercase module title, Method selector, grouped parameter controls, and Run module button
- User-node parameter controls now use the same denser label/input styling as Vshale module controls
- Fixed a renderer crash for legacy cached user-node records that predate `methods[]`
- User-node properties and registration now treat missing `methods`, `params`, `inputs`, and `outputs` as empty arrays
- Added renderer regression coverage for a cached user-node contract with `methods: undefined`
- Added optional user-node contract `methods[]` plus param `scope` / `method` metadata for method families and input-specific parameter sets
- Extended normalized user-node records and renderer types to carry methods and scoped params through `/user-nodes`
- Added generic workflow user-node properties:
  - `Models` appears when a contract has multiple methods or a select method/model param
  - `Config` groups parameters by `input:<id>`, `pair:<ids>`, `row`, or matching input-id prefixes
  - Curve outputs reuse workflow output naming, write-enable, dataset target, and conflict controls
- User-node workflow persistence honors `curveName` and `writeEnabled`
- Workflow execution passes a selected user-node method into `params["method"]` unless the contract already provides a method select param id
- Added backend coverage for selected-method params reaching Python
- Added renderer coverage for method tabs, grouped two-curve params, curve-output naming defaults, and legacy cached records
- Preserved shared Scope fan-out behavior for Vshale; Vshale filters `scope.resolved` to its own input requirement before compute
- User-node workflow properties now always show `Models` and `Config` tabs for every saved user-created node
- User-node `Models` tab hides Method when the contract has no methods
- User-node registration now marks Config customization on for cached user-node contracts so the header matches the panel affordance
- User-node `Config` is now output/save-only; all user parameters stay in `Models`
- User-node `Models` now includes a Vshale-style Scope preview table with well/zone search and columns derived from declared methods/params

## Verification

- `npm run test -- UserNodeWorkflowProperties.test.tsx`
- `npm run test -- UserNodeWorkflowProperties.test.tsx userNode.test.ts`
- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`
- `python -m pytest backend/tests/test_workflow_user_nodes.py backend/tests/test_user_nodes_persist.py -q`
- `cd backend && python -m pytest tests/ -v -q`

## Next

- Add editor affordances for authoring `methods[]` visually
- Add explicit built-in SP Vshale semantics only after the petrophysics decision is approved
- Add Wiki registry indexing and connect `agent_visible` nodes to the future Agent Orchestrator V2

## Warnings

- The repo still contains unrelated modified files; current slice only covers user-node Models/Config properties and legacy-cache crash hardening
- `docs/ProductBible.md` is referenced by AGENTS.md but is absent from this checkout, so no petrophysics method decision was invented
- Existing legacy Agent and workflow node paths remain active by design
- User Python still cannot touch DuckDB; it only returns JSON, and the service layer persists validated Curve outputs
