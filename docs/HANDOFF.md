# ClastOS Handoff — User Node Registry Foundation

**Last agent:** Codex
**Date:** 2026-04-27

## Completed

- Added a backend user-node contract registry beside the legacy Agent/workflow implementation
- The registry discovers `.node.json` contracts from `CLASTOS_USER_NODE_LIBRARY` / `~/ClastOS/UserNodes` and the active project `UserNodes/`, with project contracts overriding global contracts by ID
- Contract discovery computes Python code hashes and validates `run(context, inputs, params)` by AST inspection without importing or executing user code
- Added `GET /user-nodes` and `GET /user-nodes/{node_id}` for normalized records with validation errors and Agent visibility status
- Added a read-only Settings `User Nodes` section showing discovered nodes, scope, validation state, and Agent visibility
- Added backend regression coverage for global/project override, invalid entrypoint reporting, and Agent visibility gating

## Next

- Add the UI form for creating/editing `.node.json` contracts instead of hand-authoring JSON
- Add the isolated subprocess runner for one active user node, with typed inputs and validated typed-dict outputs
- Add workflow palette integration only after the runner is validated, keeping legacy `Scope`/`Vshale` untouched
- Add Wiki registry indexing and connect `agent_visible` nodes to the future Agent Orchestrator V2

## Warnings

- The repo still contains unrelated modified and untracked files that predated this task; this handoff only covers the user-node registry slice
- Existing legacy Agent and workflow node paths remain active by design
- User Python is not executed yet; this slice only discovers and validates contracts structurally
