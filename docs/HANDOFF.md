# ClastOS Handoff — User Node Workflow Execution

**Last agent:** Codex
**Date:** 2026-04-28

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
- Split the User Nodes Settings list into per-node cards and added a test-run toggle for active valid nodes
- The test-run panel accepts JSON `context`, `inputs`, and `params`, calls `POST /user-nodes/{node_id}/run`, and renders outputs or traceback
- Added jsdom coverage for successful dry-run payload submission and traceback rendering
- Added `POST /user-nodes/project-contracts` to write project-scoped contracts into active project `UserNodes/{id}/`
- Added a basic Settings contract editor for id/name/version/category, Python/Wiki paths, active state, and Agent execution permission
- Added backend and frontend coverage for project contract saves
- Expanded the Settings contract editor with structured input, output, and parameter rows
- Input rows now capture matching hints for measurements, curve names, and dataset types
- Parameter rows now capture default, unit, min/max, and select options
- Added `POST /user-nodes/{node_id}/run-and-persist` for validated Curve output writes
- Persistence reuses workflow outputConfig and the existing workflow curve-output service
- Added a Settings `Output Config` JSON box and separate `Run & Save` action
- Added backend and frontend coverage for run-and-persist behavior
- Added Project Browser refresh after successful user-node persisted outputs
- Added frontend coverage that refresh only fires for `done` responses with persisted outputs
- Added active valid user nodes to the Workflow palette as draggable `user_node:{id}` draft cards
- Added a generic renderer registration for persisted user-node workflow cards without enabling backend workflow execution yet
- Added backend workflow execution for `user_node:{id}` nodes
- Workflow user-node contract v1 accepts exactly one `scope` input and maps it to the first declared `Curve` input
- Added backend and frontend coverage for Scope → user-node → persisted Curve execution

## Next

- Add richer user-node workflow binding for multiple inputs and non-Curve input types
- Add Wiki registry indexing and connect `agent_visible` nodes to the future Agent Orchestrator V2

## Warnings

- The repo still contains unrelated modified and untracked files; this handoff only covers the user-node workflow execution slice
- Existing legacy Agent and workflow node paths remain active by design
- User-node workflow execution currently supports one scoped Curve input; multi-input binding remains future work
- User Python still cannot touch DuckDB; it only returns JSON, and the service layer persists validated Curve outputs
- The subprocess is isolated from the app process and receives typed payloads only, but full OS-level sandboxing/import allowlists remain future hardening work
