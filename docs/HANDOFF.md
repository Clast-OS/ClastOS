# ClastOS Handoff — User-Node Workflow Uses Preview-Row Endpoint Values

**Last agent:** Codex
**Date:** 2026-05-07

## Completed

- Fixed `backend/services/user_nodes/workflow_input.py` so workflow-backed user nodes resolve numeric endpoint params from the same scoped row slice shown in the preview table, not from the higher-level source selector alone
- Row-level `endpoint_overrides` still merge before execution, and endpoint source options such as `max_value` now resolve against the row interval the table is showing
- Added backend regression coverage in `backend/tests/test_user_nodes_scoped_run.py` for both row-override execution and zone-sliced endpoint-source execution

## Verification

- `python -m pytest backend/tests/test_user_nodes_scoped_run.py -q`
- `python -m pytest backend/tests/ -v -q`
- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent` still fails in the existing canvas hook path noted below

## Next

- Re-run the affected user-created workflow node from the properties table and verify the runtime now uses the numeric values shown in the row table
- If a node uses `global_p5` / `global_p95` across multiple preview rows, confirm whether the intended source is whole-table aggregation or the currently resolved row slice

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
- Full backend pytest may still emit existing deprecation and thread-warning noise unrelated to this change
