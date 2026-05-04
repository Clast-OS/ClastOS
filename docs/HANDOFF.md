# ClastOS Handoff — User Node Models/Config

**Last agent:** Codex
**Date:** 2026-05-04

## Completed

- Added optional user-node contract `methods[]` plus param `scope` / `method` metadata so user-authored nodes can describe method families and input-specific parameter sets without custom frontend code
- Extended normalized user-node records and renderer types to carry methods and scoped params through `/user-nodes`
- Added generic workflow user-node properties: `Models` appears when a contract has multiple methods or a select method/model param; `Config` groups parameters by `input:<id>`, `pair:<ids>`, `row`, or matching input-id prefixes
- Reused existing workflow output naming for user nodes with Curve outputs, so Config can expose curve name, save target, conflict behavior, and write toggle
- User-node workflow persistence now honors `curveName` and `writeEnabled`, so the Config tab’s curve output controls affect saved curves instead of being decorative
- Workflow execution now passes a selected user-node method into `params["method"]` unless the contract already provides a method select param id
- Added backend coverage that a selected user-node workflow method reaches Python, and renderer coverage for method tabs, grouped two-curve params, and curve-output naming defaults
- Verification passed: `python -m pytest backend/tests/test_workflow_user_nodes.py -q`, `python -m pytest tests/ -v -q` from `backend/`, `npm run typecheck --silent`, `npm run lint --silent`, and `npm run test --silent`
- Implemented shared Scope fan-out for Vshale by filtering `scope.resolved` to the Vshale input requirement before compute, so one Scope can include GR plus other method/node requirements without Vshale consuming the wrong curve rows
- Added `backend/services/workflow_vshale/scope_rows.py` for consumer-side Scope row filtering with default `measurement=gamma_ray` behavior and optional `input_requirement` / `inputRequirement` config override
- Updated Scope Oracle readiness copy to label multiple downstream consumers as `N downstream nodes` instead of implying the Scope has only one target
- Added backend regression coverage where one Scope resolves both `GAMMA` and `RHOB`, while Vshale consumes only the gamma row
- Updated the Scope Oracle cached-universe renderer test to include a real Scope → Vshale graph edge
- Verification passed: `python -m pytest backend/tests/test_workflow_vshale_scope_filter.py -q`, `python -m pytest tests/ -v -q` from `backend/`, `npm run typecheck --silent`, `npm run lint --silent`, and `npm run test --silent`
- Moved the workflow node palette out of the workflow canvas and into the left dock as a first-class `Palette` tab beside `Explorer`
- Added active-workspace tab detection so the dock can pass the focused workflow id into the palette for drag/drop without relying on the old inline `WorkflowView` panel
- Added renderer regression coverage for the new dock tab and the workspace-layout active-tab helper
- Removed the old fixed-width inner sidebar shells from both `Explorer` and `Palette` so each tab now fills the dock all the way to the canvas edge without the stray internal vertical divider
- Fixed workflow user-node labels so both new nodes and old persisted `User Node <id>` cards resolve to the saved node-editor contract name instead of the internal slug, while still preserving real custom workflow labels
- Added a small renderer-side user-node registry cache so workflow registration/default config can synchronously reuse the saved contract name after list/save calls
- Captured explicit user-node Python `print(...)` output in the isolated worker and returned it separately from structured node outputs/tracebacks as `console`
- Updated user-node dry-run results so the renderer shows traceback line info, printed output, validation errors, or a quiet success message instead of dumping the full transport JSON blob
- Added backend regression coverage for Python `print(...)` capture and frontend formatter coverage that transport metadata like `duration_ms` stays out of the user-facing output
- Moved the user-node editor `Python Output` panel below the source editor instead of keeping it in a wide-screen side rail
- Updated the user-node contract form render test to lock in that stacked editor/output order
- Improved the user-node child worker so top-level `inputs[...]` and `params[...]` misses now raise a targeted message that includes the missing key and the available binding ids
- Normalized whitespace around user-node input and param ids for direct editor runs and workflow-scoped runs, fixing contracts that saved ids like `sp `
- Updated the node editor Scope Oracle controls so Preview is secondary and Run & Save is the primary persisted-output action, with coverage that successful saves refresh Project Browser
- Fixed numeric parameter editing so partial negative values like `-` do not render as `NaN`, while completed values like `-30` save as numbers
- Flattened the user-node contract editor to a single outer scroll path, reduced embedded editor height, and kept Python Output visible beside the source editor on wide screens
- Removed the user-facing manual JSON test-run entrypoint from `UserNodeCard`, leaving the newer editor and Scope Oracle flow as the visible path
- Added backend regression coverage for the `inputs["sp"]` failure mode so contract/code mismatches stay easy to diagnose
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
- Workflow user-node contract v1 accepts one `scope` port and maps its resolved rows to declared typed inputs
- Added backend and frontend coverage for Scope → user-node → persisted Curve execution
- Split user-node workflow request building into scoped-row extraction, typed payload builders, and contract-driven binding
- User-node workflow binding now maps Scope `resolved` rows into multiple declared inputs by measurement, curve name, and dataset type
- Supported workflow input payloads now include `Curve`, `DataFrame`, `Well`, `Dataset`, and `Project` JSON objects
- Added backend service coverage for multi-input user-node binding with GR, RHOB, Well, Dataset, Project, and DataFrame payloads
- Split workflow Scope oracle SQL/contract building out of the node file so `scope.py` stays thin
- Scope workflow execution now accepts `requirements[]` in addition to the legacy single `requirement`
- Scope resolved rows now include canonical alias/PWLS measurement values, `dataset_type`, and per-row requirement metadata
- Added end-to-end backend coverage for Scope resolving GR+RHOB and feeding both curves to a user-authored Python node

## Next

- Add editor affordances for authoring `methods[]` visually; for now, users can get Models via either `methods[]` in `.node.json` or a select param named/labelled method/model
- Add explicit built-in SP Vshale semantics only after the petrophysics decision is approved; the fan-out and user-node property plumbing are now ready for it
- Add Wiki registry indexing and connect `agent_visible` nodes to the future Agent Orchestrator V2

## Warnings

- The repo still contains unrelated modified and untracked files; this handoff covers the user-node Models/Config properties slice
- `docs/ProductBible.md` is referenced by AGENTS.md but is absent from this checkout, so no petrophysics method decision was invented
- Existing legacy Agent and workflow node paths remain active by design
- User-node workflow execution can bind multiple typed inputs from one Scope payload; backend Scope supports multiple requirements, and Vshale now consumes only its matching requirement
- User Python still cannot touch DuckDB; it only returns JSON, and the service layer persists validated Curve outputs
- The subprocess is isolated from the app process and receives typed payloads only, but full OS-level sandboxing/import allowlists remain future hardening work
