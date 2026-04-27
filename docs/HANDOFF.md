# ClastOS Handoff — User Node Dry-Run Runner Foundation

**Last agent:** Codex
**Date:** 2026-04-27

## Completed

- Added a backend user-node contract registry beside the legacy Agent/workflow implementation
- The registry discovers `.node.json` contracts from `CLASTOS_USER_NODE_LIBRARY` / `~/ClastOS/UserNodes` and the active project `UserNodes/`, with project contracts overriding global contracts by ID
- Contract discovery computes Python code hashes and validates `run(context, inputs, params)` by AST inspection without importing or executing user code
- Added `GET /user-nodes` and `GET /user-nodes/{node_id}` for normalized records with validation errors and Agent visibility status
- Added a read-only Settings `User Nodes` section showing discovered nodes, scope, validation state, and Agent visibility
- Added backend regression coverage for global/project override, invalid entrypoint reporting, and Agent visibility gating
- Added dry-run execution for active valid user nodes through `POST /user-nodes/{node_id}/run`
- Dry-runs execute in a child Python process, pass only JSON `context`/`inputs`/`params`, capture Python traceback, and validate typed-dict output shape
- Added renderer API types/client for future UI testing controls
- Added backend regression coverage for successful dry-runs, inactive-node rejection, and traceback capture

## Next

- Add the UI form for creating/editing `.node.json` contracts instead of hand-authoring JSON
- Add a Settings-panel test-run affordance that feeds sample typed inputs to `POST /user-nodes/{node_id}/run`
- Add output persistence after dry-run validation, using workflow-style outputConfig and keeping Python away from DuckDB
- Add workflow palette integration only after the runner is validated, keeping legacy `Scope`/`Vshale` untouched
- Add Wiki registry indexing and connect `agent_visible` nodes to the future Agent Orchestrator V2

## Warnings

- The repo still contains unrelated modified and untracked files; this handoff only covers the user-node dry-run runner slice
- Existing legacy Agent and workflow node paths remain active by design
- User Python is executed only through the dry-run subprocess endpoint; this slice still does not persist outputs
- The subprocess is isolated from the app process and receives typed payloads only, but full OS-level sandboxing/import allowlists remain future hardening work
