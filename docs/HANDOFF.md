# ClastOS Handoff — User-Node Workflow Row Overrides Reach Runtime Params

**Last agent:** Codex
**Date:** 2026-05-07

## Completed

- Fixed `backend/services/user_nodes/workflow_input.py` so workflow-backed user nodes resolve row-level `endpoint_overrides` into the actual numeric params passed to Python runtime code
- Scoped runs now also merge row-level method overrides before execution, matching what the endpoint preview table shows in the renderer
- Added backend regression coverage in `backend/tests/test_user_nodes_scoped_run.py` for the “table override exists but runtime still uses old param value” path

## Verification

- `python -m pytest backend/tests/test_user_nodes_scoped_run.py -q`
- `python -m pytest backend/tests/ -v -q`
- `npm run typecheck --silent`
- `npm run lint --silent`
- `npm run test --silent`

## Next

- Re-run the affected user-created workflow node from the properties table and verify the saved output now reflects the edited row endpoints and row method
- If a node uses `global_p5` / `global_p95` across multiple scoped rows, confirm whether the desired behavior is per-row-local stats or whole-scope stats so the backend resolution rule can be tightened further

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
- Full backend pytest may still emit existing deprecation and thread-warning noise unrelated to this change
