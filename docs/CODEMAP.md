---
# ClastOS — Codebase Map

**Status:** Reference map for agents and new contributors. Read
[`START-HERE.md`](START-HERE.md) first, then jump to the section you need via
the table of contents below.

- **Product behavior and data model:** `docs/ProductBible.md` (authoritative)
- **Agent rules:** `AGENTS.md` (authoritative)
- **API routes:** [`docs/codemap/api-routes.md`](codemap/api-routes.md) — generated, never hand-edit
- **Agent tools:** [`docs/TOOLS.md`](TOOLS.md) — generated, never hand-edit
- **Tests:** [`docs/TESTS.md`](TESTS.md) — generated, never hand-edit

Generated files are refreshed by `npm run docs:generate`. Path references in
this file are validated by `npm run docs:check`, which fails the commit if any
referenced file has moved.

## Table of Contents

- [Backend API Endpoints](#backend-api-endpoints)
- [Database Tables](#database-tables)
- [Project Browser](#project-browser)
- [Project Access](#project-access)
- [Frontend Stores](#frontend-stores)
- [Agent Feature (src/renderer/features/agent/)](#agent-feature-srcrendererfeaturesagent)
- [App Shell](#app-shell)
- [Import Wizard](#import-wizard)
- [Frontend Tooling](#frontend-tooling)
- [Repo Tooling](#repo-tooling)
- [Agent Backend (backend/agent/)](#agent-backend-backendagent)
- [User Node Registry (backend/services/user_nodes/)](#user-node-registry-backendservicesuser_nodes)
- [User Nodes Frontend (src/renderer/features/user-nodes/)](#user-nodes-frontend-srcrendererfeaturesuser-nodes)
- [Project Browser (src/renderer/features/project-browser/)](#project-browser-srcrendererfeaturesproject-browser)
- [Workflow Frontend (src/renderer/features/workflow/)](#workflow-frontend-srcrendererfeaturesworkflow)
- [Workflow Backend Nodes (backend/workflow/nodes/)](#workflow-backend-nodes-backendworkflownodes)
- [Workflow Plot Integration](#workflow-plot-integration)
- [Canvas Engine (features/canvas-engine/)](#canvas-engine-featurescanvas-engine)
- [Canvas Hooks (features/canvas/hooks/)](#canvas-hooks-featurescanvashooks)
- [Canvas Views (src/renderer/views/)](#canvas-views-srcrendererviews)
- [Canvas 1.0 (features/canvas-1.0/) — preview, side-by-side with classic canvas](#canvas-10-featurescanvas-10--preview-side-by-side-with-classic-canvas)
- [Loading Feature (features/loading/)](#loading-feature-featuresloading)
- [Import Wizard (features/import-wizard/) (NEW)](#import-wizard-featuresimport-wizard-new)
- [Recovery Additions (2026-04-14)](#recovery-additions-2026-04-14)
- [Shared Components (src/renderer/components/)](#shared-components-srcrenderercomponents)
- [Petrophysics Equations (backend/petrophysics/equations/vshale/)](#petrophysics-equations-backendpetrophysicsequationsvshale)
- [Depth Alignment (manual tie-point)](#depth-alignment-manual-tie-point)
- [Sonic Processing Lab](#sonic-processing-lab)
- [Backend Services (backend/services/)](#backend-services-backendservices)
- [Electron Main Process (src/main/)](#electron-main-process-srcmain)
- [Backend App/Test Harness](#backend-apptest-harness)
- [External Agent Workspace (MCP)](#external-agent-workspace-mcp)
- [IPC Channels](#ipc-channels)
- [Zone System (WP1–WP12)](#zone-system-wp1wp12)
- [Test Coverage](#test-coverage)
- [Known Gaps](#known-gaps)

## Backend API Endpoints

The route table is **generated**, not hand-maintained. Regenerate with:

```bash
cd backend && python3 scripts/generate_api_routes.py
```

- Current table: [`docs/codemap/api-routes.md`](codemap/api-routes.md) — 142 routes
- Source of truth: `backend/api/registry.py` (`ROUTERS`)

To add a route, add the router to `ROUTERS` and re-run the generator. Never
edit the generated table by hand.

## Database Tables
Tables split into `backend/database/tables/`:
- users — backend/database/tables/users.py
- projects, wells, datasets — backend/database/tables/projects.py
- aliases, pwls_properties, curve_display_defaults — backend/database/tables/curves.py
- curve_data, text_curve_data, depth_gaps — backend/database/tables/curve_data.py
- waveform_channels — backend/database/tables/tables_waveforms.py (compact DLIS multi-sample channels: one row per channel with little-endian BLOBs — int16 raw counts / float32 — plus float64 depths in project units and untouched originals; written by commit_dlis_service via services/waveform_store.py, bridged to the STC cache contract by services/waveform_lab.py)
- deviation_surveys, deviation_survey_data — backend/database/tables/deviation_surveys.py
- formation_tops — backend/database/tables/formation_tops.py
- vault_files, audit_log — backend/database/tables/vault_audit.py
- workflows, canvas_documents, workflow_instances, workflow_executions, workflow_runs — backend/database/tables/workflows.py
- workflow_run_records (durable RunRecord history, written by workflow/store.py) — backend/database/tables/workflow_run_records.py
- Zone tables — backend/database/tables/zones/ (zone_datasets.py, zone_slots.py, zone_edit_journal.py)
- Seed data — backend/database/tables/seed_*.py (7 files)
- Catalog tables — backend/database/tables/tables_catalog.py
  - `measurement_pwls_map`, `quantity_units`, `lab_column_aliases`, `fields`, `curve_health_defaults`, `field_curve_health_overrides`
  - `curves` inventory rollups: `family` (PWLS-anchored), `valid_count`, `total_count` via `ALTER … ADD COLUMN IF NOT EXISTS` (stamped at commit, backfilled in background)
- **services/curve_family.py** — backend/services/curve_family.py:1
  - PWLS-first family resolver (mnemonic → `pwls_curve_aliases` → property → parent walk → first map hit; explicit `MNEMONIC_OVERRIDES` for PWLS bad entries like LLD → ratio) plus `valid_count` (flag ≠ missing)
- **services/project_coverage.py** — backend/services/project_coverage.py:1
  - `GET /project/coverage` source: one GROUP BY over committed `family`/`valid_count`/`total_count` rollups (well × family cells + well headers; per-curve detail on `?well_id=`); same source as explorer Coverage nodes and the agent tool
- **services/coverage_backfill.py** — backend/services/coverage_backfill.py:1
  - Bounded background backfill of `family`/`valid_count`/`total_count` for pre-existing curves (daemon thread with a private connection to the project file — never the shared connection, which aborts natively under concurrent cross-thread use); skips when no project DB is open; fired after LAS/DLIS commits
- Import wizard tables — backend/database/tables/tables_import_wizard.py
  - `rca_basic_properties`, `scal_relative_permeability`, `scal_curve_data`, sidecars, `correction_log`, `file_fingerprints`
- Session tables — backend/database/tables/tables_sessions.py
- Workflow runner tables — backend/database/tables/workflow_runs.py
- Display tables — backend/database/tables/tables_display.py

## Project Browser
- **ProjectBrowserDock.tsx** — src/renderer/components/ProjectBrowserDock.tsx:14
  - Owns the dock tab strip (`explorer` / `palette` / `zones` / `inventory`) and mounts each tab's panel
- **inventory-intent/IntentTabPanel.tsx** — src/renderer/features/inventory-intent/IntentTabPanel.tsx:1
  - The `Inventory` tab: pick or author an intent, watch the compiled plan render live, make it the project's active intent, and hand it to the agent in one click
  - `IntentEditor.tsx` edits the whole intent spec (no apply button — the plan preview is the confirmation); `IntentPlanView.tsx` renders matched wells, shortfalls, log-family matches with their evidence, document evidence, unresolved mnemonics, and excluded wells
  - `useInventoryIntent.ts` loads intents and vocabulary, recompiles the read-only plan whenever the saved intent changes, and builds the handoff prompt via `intentHandoffPrompt`
  - Targets are picked from the live vocabulary: measurements this archive actually holds (with well counts) first, then the full PWLS-backed catalogue, plus id-addressable log families and document topics
- **agent/sendAgentMessage.ts** — src/renderer/features/agent/sendAgentMessage.ts:1
  - Starts an agent turn on the user's behalf from outside the agent panel: resolves the default profile, posts `/agent/chat`, records the thread id, then opens the panel so it rehydrates and subscribes
- **ProjectBrowser.tsx** — src/renderer/features/project-browser/ProjectBrowser.tsx:53
  - F2 rename now skips zonation leaf rows so zone removal does not fall into the dataset rename path; the browser now refreshes a Trash section after deletes
- **TrashSection.tsx** — src/renderer/features/project-browser/components/TrashSection.tsx:13
  - Collapsible Trash row showing inactive wells/datasets/curves with restore controls and a guarded Empty Trash affordance
- **trashApi.ts** — src/renderer/features/project-browser/trashApi.ts:4
  - Frontend helpers for project Trash list, restore, and guarded empty requests
- **DatasetNode.tsx** — src/renderer/features/project-browser/components/DatasetNode.tsx:62
  - Zonation rows now expose the project-browser context menu on right-click with stable zone node ids
  - Stored waveform channels render as child rows under an expanded dataset (name + geometry in JetBrains Mono) plus a collapsed Waves count badge; rows come from the `waveform_channels` table via the inventory view payload
- **ProjectContextMenu.tsx** — src/renderer/features/project-browser/components/ProjectContextMenu.tsx:55
  - Zone context menus now surface a destructive “Remove Zone” action
- **DeleteConfirmBox.tsx** — src/renderer/features/project-browser/components/DeleteConfirmBox.tsx:13
  - Zone delete confirmations now include the interval span when top/base are known
- **useProjectBrowserDeleteActions.ts** — src/renderer/features/project-browser/hooks/useProjectBrowserDeleteActions.ts:15
  - Zone removal now loads the zonation dataset seq and clears `zone_name` through `/zones/datasets/{id}/edit`
- **useProjectBrowserEffects.ts** — src/renderer/features/project-browser/hooks/useProjectBrowserEffects.ts:70
  - Keyboard delete/backspace now handles selected zone rows as well as wells/datasets/curves
- **DatasetNode.test.tsx** — src/renderer/features/project-browser/components/DatasetNode.test.tsx:11
- **ProjectContextMenu.test.tsx** — src/renderer/features/project-browser/components/ProjectContextMenu.test.tsx:11
- **useProjectBrowserDeleteActions.test.tsx** — src/renderer/features/project-browser/hooks/useProjectBrowserDeleteActions.test.tsx:12

## Project Access
- **project_db_connect.py** — backend/database/project_db_connect.py:7
  - Shared `open_project_database(...)` helper that wraps `duckdb.connect(...)` and classifies open failures from the DuckDB message itself: a conflicting file lock (another session holds the project) and an unreplayable write-ahead log are separate typed errors, never inferred from the mere presence of a `.wal` file
  - Forced recovery stops the lock holder (SIGTERM, then SIGKILL only if it is wedged) and lets DuckDB replay the WAL; an unreplayable WAL is moved aside as `*.wal.corrupt-<ts>` for a manual restore instead of being deleted
- **test_project_open_failures.py** — backend/tests/test_project_open_failures.py:13
  - Regression coverage for sanitized WAL-recovery failures during `/projects/discover` metadata reads and `/projects/open` initialization, plus plain-English 409/500 responses for locked and unrecoverable projects
- **test_project_db_lock_recovery.py** — backend/tests/test_project_db_lock_recovery.py:1
  - Integration coverage for locked and corrupt-WAL recovery against real DuckDB files and a real second process: a live WAL is never deleted, forced recovery replays the holder's WAL, and a corrupt WAL is quarantined rather than destroyed
- **test_projects_api.py** — backend/tests/test_projects_api.py:1
  - Regression coverage that `/projects/wells` includes the active `project_id` alongside the well tree payload

## Frontend Stores
- **useCrossplotStore** — features/crossplot/crossplotStore.ts
- **appStore** — shared/stores/appStore.ts
  - Agent shell: `agentPanelOpen`, `setAgentPanelOpen`, `toggleAgentPanelOpen`
  - Agent data directory: persisted `dataDirectory`/`setDataDirectory` (survives restarts), sent as `project_context.data_directory` in UI snapshots so folder tools default to it
- **authStore** — stores/authStore.ts
- **loadingStore** — features/loading/store/loadingStore.ts
- **projectStore** — shared/stores/projectStore.ts
  - Restore: `restoreProjectFromPath` reopens the last project from persisted `currentProjectPath`; browser refreshes now backfill a missing/stale `activeProject.project_id` from `/projects/wells`
- **projectStore.test.ts** — shared/stores/projectStore.test.ts:1
  - jsdom regression coverage that a project-browser refresh hydrates the active project id before scope-oracle consumers query the backend
- **selectionStore** — shared/stores/selectionStore.ts
- **plotInstanceStore** — stores/plotInstanceStore.ts
  - Persisted document runtime state for tabs (`canvasId`, `chartId`, workflow config linkage) with hydration gate
- **canvasPersistence** — stores/slices/canvasPersistence.ts:27
  - Canvas saves now create unsaved documents with `POST /canvases` before switching to `PUT /canvases/{id}`, and immediately resave if the snapshot changed during an in-flight save so zone/canvas edits are not dropped
- **canvasPersistence.test.ts** — stores/slices/canvasPersistence.test.ts:1
  - Frontend regression coverage for POST-first new-canvas saves and the mid-save snapshot retry path
- **canvasPersistenceLoad** — stores/slices/canvasPersistenceLoad.ts:23
  - Reloads now replace in-memory canvas documents when backend canvas JSON changes even if the canvas ID list is unchanged, preserving the current active canvas when possible so backend-healed stale zonation links are not ignored
- **canvasPersistenceLoad.test.ts** — stores/slices/canvasPersistenceLoad.test.ts:1
  - Frontend regression coverage for refreshing an existing canvas after `/canvases` returns healed JSON for the same canvas ID
- **canvasSelectionSlice** — stores/slices/canvasSelectionSlice.ts:33
  - Selection state now carries `zoneCreationTrackId`, `zoneCreationExitPromptTrackId`, and `setZoneCreationExitPromptTrackId(...)` so the Properties tab can show or dismiss the zone-exit choices without leaving creation mode
- **useCanvasKeyboardActions** — features/canvas/hooks/useCanvasKeyboardActions.ts:23
  - `Escape` during zone creation now also writes a track-level Properties context for the active zones track, so the zone-exit prompt appears in the dock immediately after a keyboard exit request
- **useCanvasKeyboardActions.test.ts** — features/canvas/hooks/useCanvasKeyboardActions.test.ts:5
  - Frontend regression coverage that the zone-creation `Escape` path now points the Properties dock at the selected track as well as arming the exit prompt
- **useCanvasZones** — views/useCanvasZones.tsx:164
  - Starting zone creation now also focuses the surface, syncs the Properties dock to the active zones track, and seeds an initial cursor depth so the first-edge draw state is visible immediately after clicking Create Zones
- **useCanvasZones.test.tsx** — views/useCanvasZones.test.tsx:1
  - Frontend regression coverage that `beginZoneCreation(...)` immediately shows the first-edge prompt and sets the Properties dock context to the active zones track
- **canvas_sanitizer.py** — backend/services/canvas_sanitizer.py:7
  - Canvas sanitization now also clears orphaned zones-track dataset links (`zoneDatasetId`, `zoneWellId`, `zoneWellName`) when a zonation dataset has been deleted from the project
- **test_canvases_api_sanitization.py** — backend/tests/test_canvases_api_sanitization.py:1
  - Backend regression coverage for stale curve references, valid zones tracks, and stale zonation dataset links being scrubbed out of `/canvases`
- **useWorkflowStore** — stores/workflowStore.ts:135
  - Fields: `workflows`, `activeWorkflowId`, `workflows[].lastNodeWidthPx`, `workflows[].nodes[].widthPx`
  - Actions: `setNodeWidthPx` persists per-node size and the workflow's last-used size
- **workflowRunStore** (NEW) — stores/workflowRunStore.ts
  - Runtime state for workflow execution: run records, node status, SSE streaming
- **workspaceStore** — stores/workspaceStore.ts
- **zoneCreatorStore** (NEW) — features/wellCanvas/ZoneCreator/zoneCreatorStore.ts
  - Zone creator panel state: selected well, dataset, slot editing
- **importWizardStore** (NEW) — features/import-wizard/store/importWizardStore.ts
  - Import wizard state: file parsing, fingerprint hits, column mapping, validation, commit flow

## Agent Feature (src/renderer/features/agent/)
- **api.ts** — backend client helpers for provider discovery, profile CRUD, secret-aware connection tests/model listing, local-server start/stop/status, and chat requests
- **dispatchUiAction.ts** — imperative cross-store handler for agent-driven UI actions such as opening the import wizard and navigating to a well canvas
- **crossplotUiAction.ts** — crossplot-specific agent UI dispatcher that opens Analysis tabs and applies live chart updates, filters, trendlines, and user-node endpoint overlay edits into `useCrossplotStore`
- **crossplotUiActionSupport.ts** — payload normalization helpers for agent-driven crossplot axes, datasets, filters, and trendline objects
- **histogramUiAction.ts** — histogram-specific agent UI dispatcher that opens Analysis Histogram tabs with resolved curve, dataset, interval, binning, grouping, and normalization config
- **types.ts** — `AgentProfile`, `AgentProvider`, `AgentModel`, `AgentThread`, message, and event contracts
- **context/buildUiStateSnapshot.ts** — now includes `crossplot_context` when a crossplot tab is active so follow-up commands can reuse the live chart, dataset scope, filters, trendlines, endpoint overlays, and selection tool
- **agentProjectRefresh.ts** — refreshes the Project Browser store after completed `calculate_vshale` tool events that created curves, so operator-written datasets appear without a manual reload
- **agentProjectRefresh.test.ts** — regression coverage for refreshing after successful Vshale writes and ignoring non-mutating tool events
- **components/AgentPanel.tsx** — embedded right-side agent panel opened from the purple toolbar affordance; now tracks an event cursor so follow-up turns on existing threads subscribe only to unread SSE events, no-ops the OS-resume listener when unavailable, and reloads project-browser data after Vshale tool writes
- **components/AgentHeader.tsx** — active profile/model header and panel close affordance
- **components/AgentMessages.tsx** — thread message rendering plus a condensed tool-activity timeline that groups repeated steps, hides low-signal background reads behind a toggle, and suppresses assistant-only tool-call scaffolding messages so “Gathering Information” preambles do not appear as final answers
- **components/toolEventSummary.ts** — tool-event parsing/grouping helper used to summarize repeated tool activity and decide which successful background reads stay hidden by default
- **components/AgentComposer.tsx** — threaded chat composer (mounts the data-directory row above the input)
- **components/AgentDataDirectory.tsx** — persisted data-folder row (Browse via native picker, clear); feeds `load_files_from_folder` when chat omits the path
- **components/AgentPanel.test.tsx** — regression coverage for multi-turn agent chat on an existing thread, preventing historical `done` events from cutting off follow-up replies
- **components/AgentPanelToolCalls.test.tsx** — regression coverage that assistant messages containing only tool-call scaffolding text are hidden while the final post-tool answer remains visible
- **components/toolEventSummary.test.ts** — regression coverage for grouped tool rows and hidden background-step counting
- **components/ModelProvidersSection.tsx** — settings section for provider discovery, profile creation/editing, defaulting, connection testing, and deletion; clears Electron-stored secrets on profile delete
- **components/ProviderProfileForm.tsx** — provider-driven profile editor for preset metadata, base URL, model, and API key; shows a llama.cpp-only auto-start section (binary/GGUF/mmproj paths, context size, GPU layers, extra args, plus Start now/Stop and live running status)
- **components/ProviderProfileCard.tsx** — per-profile settings card with edit/default/test/delete actions
- **components/ProviderModelPicker.tsx** — manual model input plus `/agent/models` discovery picker for saved profiles
- **api.test.ts** — frontend regression coverage for secret-aware connect/model loading calls
- **dispatchUiAction.test.ts** — frontend regression coverage for import-wizard, well-navigation, and crossplot-opening/filter/trendline/endpoint agent UI actions
- **context/buildUiStateSnapshot.test.ts** — regression coverage that an active crossplot contributes chart/axis/scope context to agent snapshots
- **components/ModelProvidersSection.test.tsx** — render regression for the new settings section

## App Shell
- **components/AppShell.tsx** — live renderer shell; now mounts `ImportWizardPanel` alongside `AgentPanel` and `LoadingPanel` so agent UI actions surface in the active app path
- **useAppInitialization.ts** — src/renderer/hooks/useAppInitialization.ts:50
  - Project restore now keeps the startup “Restoring project session...” gate up until the canvas store has been reset and `/canvases` has finished loading, preventing stale in-memory canvases from issuing transient curve-data requests during app boot

## Import Wizard
- **features/import-wizard/api.ts** — frontend import-wizard API client; `fetchWells()` now unwraps the `/projects/wells` `{ wells: [...] }` payload shape correctly

## Frontend Tooling
- **vitest.d.ts** — local Vitest type shim; now includes `afterEach`, `vi`, and basic mock matcher typings used by frontend tests

## Repo Tooling
- **.python-version** — /.python-version:1
  - Repo-root pyenv pin now matches `backend/.python-version` (`3.11.9`) so root-level `python` commands use the same interpreter as backend commands during the PydanticAI migration

## Agent Backend (backend/agent/)
- **prompt_rules.py** — backend/agent/prompt_rules.py:1
  - `DOMAIN_INSTRUCTIONS` keyed by the same domain names as `get_tools_for_domain`, plus the shared `SYSTEM_PROMPT`/`BASE_PROMPT` text. This is the file to edit when changing agent tone or per-domain routing rules; `system_prompt.py` layers the SOP-first routing on top
- **system_prompt.py** — backend/agent/system_prompt.py:1
  - Shared SOP-first prompt for the live PydanticAI runtime; routes all petrophysical computation through SOP/user-node native nodes via `preview_sop_plan`/`execute_sop_plan` and removes direct-calculation language from the default prompt
- **deps.py** — backend/agent/deps.py:6
  - `AgentDeps` dataclass used by the live PydanticAI runtime (`project_id`, `user`, `thread_id`, `active_project_path`)
- **approval.py** — backend/agent/approval.py:5
  - `requires_approval(...)` marker decorator scaffold for the deferred-tool approval migration
- **manifest.py** — backend/agent/manifest.py:4
  - Live `/agent/manifest` source; derives tool names and kinds from the active PydanticAI registry instead of the deleted LangGraph schema builder
- **tools/crossplot.py** — split registry entrypoint that combines read-only crossplot data tools with crossplot UI-control tools
- **tools/crossplot_read_tools.py** — agent read tools for crossplot data, curve resolution, and mineral lines
- **tools/crossplot_ui_tools.py** — operator tools that open/configure crossplots, manage dataset scope and filters, add trendlines, and set user-node endpoint overlays through renderer UI actions
- **tools/crossplot_support.py** / **tools/crossplot_schemas.py** — shared scope resolution, snapshot-aware chart targeting, payload builders, and focused Pydantic models for the crossplot agent surface
- **model_factory.py** — backend/agent/model_factory.py:32
  - Builds PydanticAI model/provider instances for the current saved profile kinds, including OpenAI-compatible providers (`openai_compatible`, `openrouter`, `ollama`, `qwen_model_studio`, `vllm`, `llama_cpp`) plus native Anthropic and Google
  - Ollama tool profiles REQUIRE a large context window: a petrophysics turn (system prompt + 20 tool schemas + project context) exceeds Ollama's 4096-token default, and per-request `options.num_ctx` is ignored on `/v1/chat/completions`. Below the cliff the model silently loses tool definitions and asks the user for tool parameters instead of calling tools. Fix: `ollama create <name>-32k -f` with `FROM <base>` + `PARAMETER num_ctx 32768`, then point the profile's `model` at it (verified 2026-09-28: 4K failed with zero tool calls, 32K called `open_crossplot` on the identical turn).
- **model_ops.py** — backend/agent/model_ops.py:94
  - Provider connect tests still list models via provider APIs, but now probe a real PydanticAI model before reporting success when the selected model is tool-capable; `llama_cpp` profiles list models as tool-capable because llama.cpp `/v1/models` omits vLLM-style `supported_parameters`, auto-start the configured local server before listing when `auto_start` is set, and fail fast with an actionable "start llama-server" message when the local server is unreachable
- **local_server.py** — backend/agent/local_server.py:1
  - On-demand `llama-server` supervisor for `llama_cpp` profiles with `auto_start` (`local_server_binary`, `local_gguf_path`, `local_mmproj_path`, `local_ctx_size`, `local_ngl`, `local_extra_args`); reuses a listening port, spawns detached (`start_new_session`) so the model survives backend restarts, appends `--jinja` for agent tool calls, waits for `/models` readiness, and raises plain-English errors for missing binary/GGUF/projector/port conflicts. Triggered from `list_models`, chat start, and the explicit local-server start/stop/status routes.
- **streaming.py** — backend/agent/streaming.py:10
  - Translates PydanticAI function-tool call/result events into the existing SSE payloads, tags deferred approvals with the live tool kind, and emits `ui_action` events for frontend-dispatchable tool results
- **runtime.py** — backend/agent/runtime.py:13
  - Minimal PydanticAI runtime scaffold with `build_agent(...)`, message-history loading, `run_turn(...)`, and `resume_turn(...)`; now defaults to the new `backend/agent/tools/` registry
  - `run_turn` routes and assembles prompt context concurrently (`_route_turn` task + `_build_turn_context` in a worker thread) so gate inference/LLM-router latency overlaps DuckDB counts and semantic recall; gate verdicts log via `get_last_gate` with `predict_ms`
- **router.py** — backend/agent/router.py:1
  - Intent classification order: keyword fast-path → follow-up heuristic → Julia-1 local gate (opt-in via `CLASTOS_JULIA_ENABLED=1`, before the LLM fallback) → LLM router. `classify_intent_with_gate` returns `(domain, gate)` with `routine`/`assisted`/`llm` modes; `llm` mode discards the local guess and falls through. `classify_intent` keeps the plain-string contract.
- **services/julia_decision.py** — backend/services/julia_decision.py:1
  - Zero-config: auto-enables when the tuned checkpoint is cached (`~/.cache/clastos/models/Julia-1-clastos`); `JULIA_MODEL_PATH` overrides, `CLASTOS_JULIA_ENABLED=0` forces off. Base weights alone never auto-enable. Prewarms on `POST /projects/open` with per-open status logging.
  - Covered by `backend/tests/test_julia_gate.py` (status, fallback, gate modes, prewarm).
  - Live calibration `backend/tests/test_julia_calibration.py` (24 labeled router cases, 75% bar, skips without weights).
  - Training data: `backend/scripts/generate_julia_router_data.py` deterministically generates ~1600 typed-decision rows (`scripts/julia_router_data/{train,valid,test}.jsonl` + manifest, 1.2MB committed) grounded in the gate's exact criteria/question strings with production history framing; contract-tested by `backend/tests/test_julia_router_data.py` (runtime-shape, grounding, split hygiene, byte-identical regen).
  - Trainer: `backend/scripts/train_julia_router_head.py` fine-tunes only the 3.7M-param decision head (encoder frozen) on CPU in minutes; tuned checkpoint lives outside the repo (`~/.cache/clastos/models/Julia-1-clastos`). Zero-shot base: 41.7% calibration (unsafe). Tuned: 100% held-out valid, 91.7% calibration. Point `JULIA_MODEL_PATH` at the tuned checkpoint before enabling (`CLASTOS_JULIA_ENABLED=1`).
- **runtime_store.py** — backend/agent/runtime_store.py:16
  - Persistent SQLite thread store for `/agent/chat`; now also keeps serialized `ModelMessage` history plus pending `approval_id` state so deferred-tool resumes can survive process restarts
- **approval_store.py** — backend/agent/approval_store.py:9
  - In-memory approval map with a fallback to the persisted thread store, allowing `/agent/tool-approvals/{id}` to recover thread lookups after the live process forgets its transient map
- **tools/__init__.py** — backend/agent/tools/__init__.py:1
  - Live per-domain tool registry for the PydanticAI runtime; now mounts project, inventory, curves, zones, catalog, crossplot, histogram, canvas, vault, import, metadata, UI-action, SOP, skill, archive, and local OCR tool sets (no direct calculation tool — the `petrophysics` domain routes to SOP native nodes plus crossplot/histogram)
- **tools/_common.py** — backend/agent/tools/_common.py:12
  - Shared helper layer for PydanticAI tools: active-project DB access, audit logging, name validation, and tool-kind metadata
- **tools/schemas.py** — backend/agent/tools/schemas.py:1
  - Shared PydanticAI tool input models for the live registry, covering crossplot, import, metadata, canvas, vault, and UI-action inputs in addition to the earlier read-only models
- **tools/sops.py** — backend/agent/tools/sops.py:1
  - Sole computation path for the agent: `list_sops` / `resolve_sop` / `preview_sop_plan` / `execute_sop_plan` plus `list/search_user_node_capabilities`; native `built_in:vshale` executes through the shared workflow Vshale implementation
- **tools/skills.py** — backend/agent/tools/skills.py:1
  - Read-only database-investigation playbook tools: `list_skills` (id, track, needs, skip_when, next, scope) and `get_skill` (full playbook); in the `data` and `chat` domains
- **tools/archive.py** — backend/agent/tools/archive.py:1
  - Bulk-intake tools for the dedicated big-archive session: background `start_archive_recon` / `get_recon_status` (operator/read; compact per-well summary out, no paging), plus paginated `scan_archive`, batched `hash_archive_files` (operator) and `sweep_las_headers` (operator, max 25) for ad-hoc use; `data` domain only
- **tools/ocr.py** — backend/agent/tools/ocr.py:1
  - Bounded local OCR tools for selected external PDFs/images: `ocr_status` and `ocr_asset`; RapidOCR/ONNX Runtime is lazy-loaded and OCR is never part of broad archive reconnaissance
- **services/ocr.py** — backend/services/ocr.py:1
  - Local OCR service with image/PDF support, PDFium rendering, existing-text short-circuiting, page/DPI/file-size bounds, serialized OCR blocks, and no remote upload path
- **tools/inventory_probe.py** — backend/agent/tools/inventory_probe.py:1
  - Catalog search, asset inspection, table/document probes, and explicit PWLS/OSDU-status semantic resolution
  - Bounded `stage_document_evidence` batches selected PDFs/documents into well-mapped reviewable evidence rows
- **tools/inventory_recommendations.py** — backend/agent/tools/inventory_recommendations.py:1
  - Proposed inventory load plans and persisted manifests; never executes source imports
- **tools/inventory_briefing.py** — backend/agent/tools/inventory_briefing.py:1
  - `build_inventory_briefing` / `get_inventory_briefing` for well-level coverage status, depth coverage, duplicate groups, document evidence, available measurements, and unmapped mnemonics
- **tools/measurement_matrix.py** — backend/agent/tools/measurement_matrix.py:1
  - `inventory_digital_logs` (header-only LAS/DLIS/LIS structure probe persisted per curve) and `build_measurement_matrix` (per-well measurement availability)
- **services/digital_log_inventory.py** — backend/services/digital_log_inventory.py:1
  - Header-only LAS/DLIS/LIS structure probe reusing the existing DLIS/LAS readers; returns one curve descriptor (mnemonic, unit, description, depth span, frame/logical-file provenance) per measurement channel and persists per-curve semantics
- **services/measurement_matrix.py** — backend/services/measurement_matrix.py:1
  - Deterministic per-well measurement availability matrix: resolved load-candidate measurements with formats, units, and per-unit depth envelopes, plus every unresolved source mnemonic (nothing hidden); no LLM or prompt inference
- **services/inventory_briefing.py** — backend/services/inventory_briefing.py:1
  - Deterministic well rollups with neutral coverage status, available measurements, unmapped mnemonics, depth ranges, curve evidence, duplicate counts, and PDF-derived candidates
- **services/inventory_catalog.py** — backend/services/inventory_catalog.py:1
  - Project-scoped source/asset/probe/manifest persistence and deterministic catalog search
- **services/tabular_probe.py / document_probe.py** — bounded CSV/XLSX/Parquet and PDF/DOCX/TXT metadata probes
  - Document probes now identify well candidates, classify formation-top/core/facies/pressure evidence, and stage reviewable candidate rows
- **services/semantic_catalog.py** — backend/services/semantic_catalog.py:1
  - PWLS-first inventory semantics; verified OSDU crosswalk rows are loaded by the pinned M27 sync, while missing references remain explicitly source-missing
- **services/inventory_recommendations.py** — backend/services/inventory_recommendations.py:1
  - Evidence-backed P1/P2/P3 recommendations and approval-neutral proposed manifests
- **database/tables/tables_inventory.py** — backend/database/tables/tables_inventory.py:1
  - Soft-deletable source, asset, semantic, table, document, duplicate, and manifest catalog tables
  - Also stores staged document evidence (`inventory_document_candidates`) and persisted briefings (`inventory_briefings`)
- **services/osdu_reference_data.py** — backend/services/osdu_reference_data.py:1
  - Explicit pinned OSDU M27/v0.30.0 manifest download, checksum, reference-value import, and reviewed PWLS-to-OSDU main-family crosswalk seeding
- **backend/scripts/sync_osdu_reference_data.py** — backend/scripts/sync_osdu_reference_data.py:1
  - Explicit project-database sync command; supports template-only import or namespace instantiation
- **database/seed_pwls/measurement_pwls_seed.py** — internal ClastOS measurement vocabulary, each row mapping a ClastOS `internal_code` to a PWLS property and canonical unit; the resolver's PWLS bridge makes every mnemonic whose PWLS property matches resolve to that measurement. Extended with unambiguous PWLS-backed borehole quantities absent from ClastOS (count rate, array conductivity, EM phase shift, phase-shift resistivity, neutron capture cross-section, water holdup, penetration rate, hole deviation). QC/flag/generic properties are intentionally excluded
- **database/seed_pwls/reviewed_aliases.py** — reviewed PWLS property-to-ClastOS mappings closing property-level gaps (caliper/photoelectric/density/shale/resistivity/temperature families); no raw mnemonic aliases are invented
- **api/inventory_routes/catalog_route.py** — read-only catalog asset and manifest endpoints
  - Read-only catalog, briefing, asset, and manifest endpoints
- **tools/intents.py** — backend/agent/tools/intents.py:1
  - `list_intents`, `get_intent`, `get_active_intent`, `preview_inventory_intent`, `activate_inventory_intent` (operator), and approval-gated `execute_inventory_intent`; in the `data` and `chat` domains
- **services/intents/** — backend/services/intents/:1
  - User-authored scope filters as plain JSON in `<project>/Intents/*.intent.json`, project-over-seed by id, no database table
  - `models.py` is the contract (`IntentSpec`): three target axes (measurement / log_family / evidence_topic), `action` (report / stage / load), and `on_shortfall` (partial_load / exclude). Rejects loading document evidence outright, and translates every pydantic complaint into plain English (D-027)
  - `compile.py` + `axes.py` compile an intent into an auditable plan by consuming `build_measurement_matrix` and `build_well_inventory` directly, so the preview a user reads and the plan the agent acts on are the same call. Reports `shortfalls` (matched wells and exactly what they lack) and `exceptions` (wells left out, with a reason) — nothing is dropped silently
  - `run.py` provides preview (read-only) and execute with the same scope-hash drift guard as `services/sops/execution.py`; execute prepares a load list and never commits a curve
  - `vocabulary.py` backs the Inventory tab pickers from the live catalog and `measurement_pwls_map`, so no measurement list is hardcoded
  - Seeded with `load-porosity-suite` (load), `search-acoustic-mr` and `search-elemental-core` (report)
- **services/log_families.py** — backend/services/log_families.py:1
  - Id-addressable log-family signatures (acoustic, magnetic resonance, elemental capture, …) promoted out of `well_inventory.py`; short codes like `k` and `ca` only match a whole `_`-delimited segment so they cannot light up `porosity_index`
- **agent/slash_dispatch.py** — backend/agent/slash_dispatch.py:11
  - A slash command resolving to an SOP with `allowed_nodes` now returns `needs_agent` and falls back to a normal model turn instead of calling `execute_sop_plan` in-process, so a writing SOP can no longer bypass the deferred-approval queue
- **skills/seed/scoped-intake.skill.md** — the procedure half of an intent: read the active intent, preview it, honour shortfalls and exceptions, and never widen the scope
- **tools/dlis.py** — backend/agent/tools/dlis.py:1
  - Read-only `inventory_dlis_holdings` (vault filenames plus caller well/family hints, per-well disposition `load_las_side` vs `load_dlis`; in `data` and `chat`) plus header-only `analyze_dlis` describe (logical files, frames, channel names, suggested frame; no channel bulk data; `data` only). No other DLIS parse tool exists
- **services/dlis_inventory.py** — backend/services/dlis_inventory.py:1
  - DLIS holdings scoping: groups vault DLIS/LIS rows per well via linked well, user hint, then filename stem; never reads file bytes; emits `dlis_holdings` coverage rows (`declared_not_measured`) until `analyze_dlis` measures them
- **loaders/dlis_parser.py** — backend/loaders/dlis_parser.py:1
  - dlisio-backed DLIS parse: lists every logical file (D-028), selects one depth-indexed frame, returns LAS-compatible curves/depths with preview truncation; `iter_dlis_frames` opens the file once and walks every frame for load-all commits, reporting unloadable frames (no depth index, unreadable data) instead of aborting; multi-sample channels are skipped by name, never silently; all dlisio reads stay inside the open-file block. `describe_dlis_file` gives the header-only variant (frames/channels/suggested frame, one index array per frame max) for agent previews
- **services/dlis_parser_service.py / commit_dlis_service.py** — backend/services/dlis_parser_service.py:1
  - `parse_dlis_file` re-export plus `commit_dlis`: by default every depth-indexed frame in every logical file becomes its own `dataset_type DLIS` dataset named after the original frame (`60B`, `10B`, ...), with well dedup and alias auto-measurement; a named logical file or frame narrows the load. Unloadable frames are reported in `skipped_frames`; the load fails only when no frame can be written. `/load/analyze` and `/load/commit` route `.dlis`/`.lis` holdings through them
- **services/skills/** — backend/services/skills/ (paths.py, registry.py)
  - Project `Skills/*.skill.md` discovery with seed-overridable roots (`backend/services/skills/seed/`, `$CLASTOS_SKILL_LIBRARY`, `<project>/Skills/`); project wins on id match. Tiny frontmatter parser, no new dependencies. Full catalog: docs/DB_INVESTIGATION_SKILLS.md
  - Chained intake stage turns now carry only each stage's declared tools; tabular, OCR, semantic-resolution, search, and load-plan tools are available only to their owning stage.
- **services/frontmatter.py** — backend/services/frontmatter.py:1
  - Shared flat frontmatter parser (`key: value`, `[a, b]` lists, `- item` lines) for skills and Markdown SOPs; no YAML dependency by design
- **services/sops/** — SOPs steer skills via ordered `allowed_skills`: planner resolves each skill and blocks on unknown ids, missing `needs`, or misordered needs; execute returns skill steps as `guidance` results. SOPs are editable Markdown (`*.sop.md` frontmatter + notes) with `*.sop.json` kept for structured policies; seed steering SOPs `new-field-intake` (full chain) and `big-archive-intake` (bulk LAS spine) ship in `backend/services/sops/seed/`
- **agent/sop_execution_summary.py** — guidance-only executions summarize as an ordered investigation runbook (never "saved 0 curves"); mixed runs report node scopes plus the runbook
- **agent/slash_loop.py** — SOP executions yielding guidance stages chain into the chat loop (`get_skill` stage 1) so the runbook is worked, not just reported; pure node/computation SOPs still answer once. Chained intake kickoffs carry 11 investigation-only tools (stages 1-5, read-only) to stay inside small-provider token limits; manifest/load stages follow with approval-gated tools
- **services/archive_intake/** — backend/services/archive_intake/ (scan.py, las_sweep.py, recon.py)
  - Read-only bulk intake for external archives: paginated `scan_archive` (histogram + file pages), batched `hash_files` (full MD5 under threshold, head/tail sample above, digests cached under project `metadata/`), batched `sweep_las_headers` (preview parse, per-file errors incl. DLIS refusal), header-only `sweep_las_headlines` (~V/~W/~C without data arrays; full Well_logs survey in seconds). Refuses relative paths and the project folder itself. `start_recon`/`recon_status` run the whole survey (walk, survey-grade 5MB-threshold hash, headline sweep, per-well family summary) on a background thread; `wait_recon_status` blocks server-side until done so the model makes one call instead of a polling loop
- **slash_index.py** — backend/agent/slash_index.py:1
  - Command palette index now also lists `/skill <id>` entries from the skill registry alongside SOP, node, and project-object commands
- **tools/project.py** — backend/agent/tools/project.py:1
  - Project/context tools for `get_app_context`, `get_current_user`, `get_project_inventory`, `list_projects`, `read_project_metadata`, and deferred `open_project` / `close_project`
- **tools/inventory.py** — backend/agent/tools/inventory.py:1
  - `list_wells`, `list_datasets`, plus `get_coverage_matrix` (well-by-family coverage from committed rollups; same source as explorer Coverage nodes)
- **CoverageNode.tsx** — src/renderer/features/project-browser/components/CoverageNode.tsx:1
  - Read-only per-well Coverage child node: lazy `/project/coverage?well_id=` fetch on expand, family rows (curves, depth span, % valid), invalidated by the `clastos:project-browser-refreshed` event
- **tools/curves.py** — backend/agent/tools/curves.py:1
  - Migrated curve inventory/data/display tools for `list_curves`, `list_measurements`, `read_curve_data`, `get_well_depth_range`, `get_curve_display_defaults`, `get_well_auto_layout`, and `get_pwls_status`
- **tools/crossplot.py** — backend/agent/tools/crossplot.py:12
  - Crossplot tools for data extraction, curve resolution, and mineral-line lookup
- **tools/histogram.py** — backend/agent/tools/histogram.py:1
  - Histogram operator tool for opening a single-curve Analysis Histogram with resolved curve, well/dataset scope, interval, and display settings
- **workflow/nodes/user_node.py** — backend/workflow/nodes/user_node.py:1
  - Dynamic backend workflow node for `user_node:{id}`; lazily imports the user-node service inside `execute_user_node` so first-touch through `services.user_nodes` cannot deadlock the `workflow <-> services.user_nodes` import cycle
- **tools/zones.py** — backend/agent/tools/zones.py:1
  - Zone tools for dataset reads plus deferred create/patch/delete/edit/undo operations
- **tools/catalog.py** — backend/agent/tools/catalog.py:1
  - Catalog tools for `resolve_columns`, `browse_pwls`, and deferred `learn_alias`
- **tools/import_las.py** — backend/agent/tools/import_las.py:14
  - Import tools for LAS preview analysis and deferred typed import commit; `analyze_las` is header-only (512KB read, no data arrays) and refuses DLIS identifiers/paths with an inventoried-not-parsed redirect to `inventory_dlis_holdings`; `commit_log` commits one vault LAS/DLIS file as log curves via `/load/commit` (DLIS by default loads every depth-indexed frame as its own frame-named dataset; a logical file or frame narrows it), approval-gated; `load_files_from_folder` vaults (checksum-reused, no duplicate vault rows) then commits every LAS/DLIS file in one folder in one call with a header preview per entry (dry_run vaults without committing), resolving the acting user for the `vault_files.loaded_by` FK; `folder_path` is optional and falls back to the snapshot `data_directory`, refusing paths inside the project folder
- **tools/canvas.py** — backend/agent/tools/canvas.py:1
  - Canvas tools for reads plus deferred create/update/delete operations
- **tools/metadata.py** — backend/agent/tools/metadata.py:19
  - Deferred destructive/metadata tools for delete_well/delete_dataset/delete_curve, rename_*, and `update_curve_measurement`
- **tools/ui_actions.py** — backend/agent/tools/ui_actions.py:13
  - UI-action tools for `switch_view`, `navigate_to_well`, `open_import_wizard`, `open_settings`, and `open_agent_panel`
- **tools/vault.py** — backend/agent/tools/vault.py:1
  - Vault tools for reads plus deferred `store_vault_file`; store now resolves the acting user for the `vault_files.loaded_by` FK instead of a literal that may not exist in `users`
- **error_text.py** — plain-English error mapper for provider/runtime failures, including recursion-limit failures from stalled workflow planning loops
- **chat_loop.py** — backend/agent/chat_loop.py:1
  - PydanticAI-backed thread bridge for the existing `/agent/chat` API surface; now reloads serialized model history from `runtime_store`, resumes deferred approvals from persisted `approval_id` state, and clears resolved approvals after completion/error
- **services/petrophysics_operator/models.py** — backend/services/petrophysics_operator/models.py:10
  - `VshaleOperatorInput.well_names_or_ids` is required, enforces `min_length=1`, accepts the `wells` alias, and now preserves `['all']` as an explicit sentinel instead of collapsing it to an empty list
- **services/petrophysics_operator/discovery.py** — backend/services/petrophysics_operator/discovery.py:8
  - `requested_wells(...)` now recognizes the explicit `"all"` token for project-wide operator runs while still rejecting true empty lists
- **services/petrophysics_operator/service.py** — backend/services/petrophysics_operator/service.py:21
  - Vshale operator batch execution now uses short-lived DuckDB connections for discovery and a fresh connection per well run, which removes the old outer-lock behavior and preserves partial failures
- **tests/agent_tool_runtime.py** — backend/tests/agent_tool_runtime.py:1
  - PydanticAI-native test helper that invokes real registered tools with typed inputs, replacing the deleted `tool_exec` compatibility path in backend tests
- **tests/test_agent_tools.py** — backend/tests/test_agent_tools.py:1
  - Regression coverage for the live manifest shape and tool-kind map; locks down that workflow/scoping tools are no longer registered in the agent runtime, plus that no direct `calculate_vshale` tool exists
- **tests/test_agent_calculate_vshale_schema.py** — regression coverage that the manifest and system prompt route computation through SOP/user-node native nodes with no direct-calculation fallback
- **tests/test_skills_registry.py** — backend/tests/test_skills_registry.py:1
  - Covers the 12 seed investigation skills (tracks, frontmatter, case-insensitive lookup), project-over-seed precedence, the `list_skills`/`get_skill` agent tools, and `/skill` slash entries
- **tests/test_sop_skill_steering.py** — backend/tests/test_sop_skill_steering.py:1
  - Covers SOP-steered skill runs: ordered skill preview steps, unknown/missing/misordered skill blockers, guidance-only and mixed skill-plus-node execution, JSON-over-MD and project-over-seed precedence
- **tests/test_archive_intake.py** — backend/tests/test_archive_intake.py:1
  - Covers paginated archive scan plus histogram/extension filter, root guards, batched hashing with cache reuse, LAS header sweep incl. per-file DLIS refusal, the archive agent tools, a full background recon session, and the `big-archive-intake` seed SOP end to end
- **tests/test_commit_log.py** — backend/tests/test_commit_log.py:1
  - Covers agent `commit_log` end to end: synthetic DLIS frame (analyze + commit, well/dataset/curves created) and LAS file commit
- **tests/test_agent_folder_load.py** — backend/tests/test_agent_folder_load.py:1
  - Covers agent `load_files_from_folder` end to end: LAS + DLIS committed from one folder, dry-run vaults without committing, failed-file isolation with non-log files untouched, missing-dir and no-project guards, and duplicate-well reuse
- **tests/test_dlis_inventory.py** — backend/tests/test_dlis_inventory.py:1
  - Covers filename/user-hint/linked-well grouping, LAS-sibling vs DLIS-load disposition, `declared_not_measured` coverage rows, the `inventory_dlis_holdings` tool, `analyze_las` DLIS refusal, and the `parse_las_file` `.dlis`/`.lis` guard
- **tests/test_dlis_parser.py / test_dlis_load.py** — backend/tests/test_dlis_parser.py:1
  - Parser: synthetic dliswriter fixtures (built at test time, never committed) covering channel values/units, preview truncation, logical-file and frame selection, index-less frames, the load-all frame iterator, and plain-English failures. Load: `/load/analyze` + `/load/commit` end to end (one dataset per original frame name, multi-logical-file loads, explicit frame narrowing, unloadable-frame skip reasons, well/dataset/curve writes, well reuse), the `analyze_dlis` agent tool, and its LAS redirect
- **tests/test_agent_errors.py** — backend/tests/test_agent_errors.py:1
  - Covers provider error text plus the new PydanticAI model-probe behavior in `connect_profile(...)`
- **tests/test_calculate_vshale_batch_concurrency.py** — backend/tests/test_calculate_vshale_batch_concurrency.py:6
  - Regression coverage that the Vshale batch service opens a fresh connection per well execution instead of reusing one long-held outer lock
- **tests/test_model_factory.py** — backend/tests/test_model_factory.py:15
  - Covers provider-kind → PydanticAI model/provider mapping plus rejection when a saved profile marks tools unsupported
- **tests/test_runtime_pydantic_ai.py** — backend/tests/test_runtime_pydantic_ai.py:14
  - Covers the new PydanticAI runtime scaffold emitting tool-start/tool-complete events before the final assistant message
- **tests/test_approval_deferred.py** — backend/tests/test_approval_deferred.py:15
  - Covers deferred approval pause + resume using native `DeferredToolRequests`/`DeferredToolResults` through `resume_turn(...)`
- **tests/test_runtime_pydantic_inventory.py** — backend/tests/test_runtime_pydantic_inventory.py:10
  - Runs `list_wells` through the default PydanticAI tool registry to confirm the new read-only inventory wave is active without injected test-only tools
- **tests/test_runtime_pydantic_curve_reads.py** — backend/tests/test_runtime_pydantic_curve_reads.py:11
  - Runs `read_curve_data` through the default PydanticAI tool registry to confirm the curve-data/display read wave is active while seeding fixture IDs through the same live tool registry
- **tests/test_runtime_pydantic_zone_reads.py** — backend/tests/test_runtime_pydantic_zone_reads.py:10
  - Runs `list_zone_datasets` through the default PydanticAI tool registry to confirm the zone read wave is active while seeding zone data through the same live tool registry
- **tests/test_runtime_pydantic_canvas_reads.py** — backend/tests/test_runtime_pydantic_canvas_reads.py:11
  - Runs `list_canvases` through the default PydanticAI tool registry to confirm the canvas read wave is active while seeding canvases through the same live tool registry
- **tests/test_chat_loop.py** — backend/tests/test_chat_loop.py:26
  - Covers the exported `run_in_thread(...)` / `resume_in_thread(...)` bridge pausing on approval, resuming via persisted history, and falling back to the stored thread approval id even after the transient approval map/profile cache is cleared

## User Node Registry (backend/services/user_nodes/)
- **models.py** — UI-defined user-node contract models: inputs, outputs, params, explicit endpoint roles, optional methods/param scopes, Python path, Wiki link, active state, and Agent execution permission
- **record.py** — normalized registry record returned to API consumers, including methods, scope, code hash, validation errors, and `agent_visible`
- **paths.py** — resolves the global library from `CLASTOS_USER_NODE_LIBRARY` or `~/ClastOS/UserNodes`, plus active project `UserNodes/`
- **load.py** — parses `.node.json` contracts and validates linked Python files without executing them
- **python_check.py** — AST-only check for `run(context, inputs, params)`
- **registry.py** — discovers global/project contracts and applies project-over-global ID precedence
- **run.py** — validates active/valid status and orchestrates dry-run execution for one user node
- **persist.py** — runs validated user nodes and persists Curve outputs through the existing workflow curve-output service, honoring workflow curve-name, write-enable config, and multi-ID replacement metadata
- **workflow_input.py** — builds workflow run requests for user nodes, combining context, typed input bindings, whitespace-normalized params, selected method, scoped endpoint row overrides, row-sliced endpoint stat resolution, and timeout; per-zone overrides that diverge from the well-level resolution fail loud (single script invocation cannot honor both) instead of being silently dropped
- **workflow_bindings.py** — maps Scope `resolved` rows into declared user-node inputs, including Curve, DataFrame, Well, Dataset, Project, and whitespace-normalized input ids
- **workflow_payloads.py** — JSON payload builders for scoped Curve data, tabular DataFrame rows, Well/Dataset summaries, and Project context
- **workflow_scope_rows.py** — extracts and requirement-matches scoped curve rows using measurement, curve-name, and dataset-type hints
- **subprocess_runner.py** — launches the user Python file through the worker process with JSON-only payloads
- **worker.py** — child-process module loader that calls `run(context, inputs, params)`, normalizes top-level input/param keys, captures explicit stdout/stderr prints, and serializes outputs or traceback with missing-key diagnostics
- **output_validate.py** — validates typed-dict output shape against declared contract outputs
- **run_models.py** — request/result models for dry-run/persist execution, including workflow curve-name and write-enable aliases
- **save.py** — validates safe node IDs and writes project-scoped `.node.json` contracts
- **test_user_nodes_contract_save.py** — endpoint coverage for project contract writes and unsafe ID rejection
- **test_user_nodes_registry.py** — endpoint coverage for global/project override, Agent visibility, and invalid Python entrypoints
- **test_user_nodes_runner.py** — endpoint coverage for successful dry-runs, traceback capture, inactive-node rejection, and missing input key diagnostics
- **test_user_nodes_persist.py** — endpoint coverage for run-and-persist curve writes, missing persistence fields, and overwrite responses that report replacement ids for canvas remaps
- **test_user_node_workflow_bindings.py** — service coverage for multi-input Scope binding into typed user-node payloads
- **test_workflow_user_nodes.py** — workflow-run coverage for `user_node:{id}` execution from Scope to saved Curve output and selected-method params
- **test_workflow_scope_multi_requirement.py** — workflow-run coverage for `requirements[]` Scope output feeding GR+RHOB into a user node

## User Nodes Frontend (src/renderer/features/user-nodes/)
- **api.ts** — frontend client for list, dry-run, run-and-persist, and project contract save endpoints; normalizes numeric parameter drafts before contract save
- **userNodeWellCanvas.ts** — user-node Well Canvas plan building + launch orchestration + input resolution (528 lines)
  - **userNodeWellCanvasTypes.ts** — shared binding/guide/plan interfaces and constants
  - **userNodeWellCanvasGuides.ts** — pure guide/scope math: endpoint resolution, percentile stats, scoped row expansion, guide materialization
  - **userNodeWellCanvasSync.ts** — binding round-trip: collectBindings from canvas meta, debounced rerun hook, workflow-node param/result sync, output-curve remap + preview
- **userNodeRegistryCache.ts** — in-memory cache of discovered/saved user-node contracts so workflow registration and canvas labels can resolve the saved editor name synchronously by id
- **types.ts** — renderer mirror of user-node contracts, methods, scoped params, explicit endpoint roles, registry records, dry-run results, and editable numeric parameter drafts
- **UserNodesSection.tsx** — read-only Settings panel showing discovered nodes, scope, validation state, and Agent visibility
- **UserNodeCard.tsx** — per-node Settings card with validation state and edit entrypoint only; manual JSON test-run access is no longer exposed here
- **UserNodeRunPanel.tsx** — JSON `context`/`inputs`/`params`/`outputConfig` form for dry-runs and explicit run-and-save execution, rendering focused error/print/output sections instead of raw transport JSON
- **UserNodeJsonBox.tsx** — JSON textarea field used by the dry-run form
- **formatUserNodeRunResult.ts** — shared formatter that prioritizes traceback line info, captured Python `print(...)` output, validation errors, and summarized curve outputs for user-facing display
- **userNodeProjectRefresh.ts** — refreshes the Project Browser after successful persisted curve outputs and remaps overwritten canvas curve refs from single or multiple replacement ids to the new `curve_id`
- **userNodeProjectRefresh.test.ts** — coverage for refresh gating on `done` responses plus single and duplicate canvas curve-id retargeting for overwritten node outputs
- **UserNodeRunPanel.test.tsx** — jsdom coverage for dry-run, run-and-save payloads, and traceback rendering
- **formatUserNodeRunResult.test.ts** — coverage that user-facing output hides transport metadata while preserving traceback and explicit print output
- **UserNodeRunControls.tsx** — Scope Oracle execution controls with secondary Preview and primary Run & Save actions
- **UserNodeEditorOutputPanel.tsx** — editor output viewer copy that distinguishes preview/save results
- **UserNodeEditorRunPanel.test.tsx** — jsdom coverage that editor Preview dry-runs and Run & Save persists outputs then refreshes the Project Browser
- **UserNodeContractForm.tsx** — Settings contract editor shell for metadata, activation, Agent permission, and structured row sections; now relies on the parent properties panel for scrolling instead of creating a nested scroll container, and stacks Python Output directly beneath the source editors
- **UserNodeIoRows.tsx** — structured input/output row editor with matching hints, tighter row density, and smaller action chrome
- **UserNodeParamRows.tsx** — structured parameter row editor with defaults, units, min/max, select options, explicit endpoint role selection, partial negative-number input support, and tighter row density
- **UserNodeSourceEditors.tsx** — source tabs plus Monaco sizing for Python/Wiki editors; height trimmed so the stacked output panel stays visible without crowding the editor
- **UserNodeRunOutput.tsx** — scrollable output renderer with a viewport-capped height for the editor output panel
- **userNodeContractArrays.ts** — small helpers and defaults for contract row editing
- **UserNodeContractForm.test.tsx** — jsdom coverage for project contract save payloads including row arrays and negative numeric parameter editing

## Project Browser (src/renderer/features/project-browser/)
- **types.ts** — BrowserNode, WellNode, DatasetNode, CurveNode, ZoneNode types
- **ProjectBrowser.tsx** — main browser component
- **components/WellNode.tsx** — well tree node
- **components/DatasetNode.tsx** — dataset tree node
- **components/CurveNode.tsx** — curve tree node
- **components/CurveNodeRow.tsx** — curve row display
- **components/CurveNodeMeta.tsx** — curve metadata display
- **components/ZoneNode.tsx** — zone tree node, now draggable for workflow scope drops
- **components/ProjectContextMenu.tsx** — right-click context menu
- **hooks/useProjectBrowserOpenActions.ts** — open browser items and start well/dataset/curve/zone drag payloads
- **hooks/useProjectBrowserDeleteActions.ts** — delete browser items
- **hooks/useProjectBrowserInspectActions.ts** — inspect browser items
- **hooks/useProjectBrowserEffects.ts** — browser side effects
- **shared/types/drag.ts** — drag MIME contracts for wells, datasets, curves, zones, and canvas documents

## Workflow Frontend (src/renderer/features/workflow/)

The old flat `src/renderer/workflow/` layout is gone. Four subdirectories own
the feature; there are no loose top-level modules.

| Directory | Files | Owns |
| --- | --- | --- |
| `store/` | 14 | Zustand graph state, split into `create*Actions` slices plus `types.ts`, `graph.ts`, `normalize.ts`, `persistConfig.ts` |
| `editor/` | 136 | React Flow canvas, node runtime, run/refresh pipeline, scope resolution |
| `nodes/` | 12 | Node definitions and contracts, discovered via `import.meta.glob` |
| `panels/` | 10 | Node property panels (Vshale, Scope, crossplot, user-node routing) |

### Key Modules
- **editor/runWorkflow.ts** — sends backend-runnable workflow specs (including `user_node:{id}`, `vshale`, `phit`, `physics_prior`, `ml_pca`, `ml_cluster_analysis`) to `/workflow/run`, then triggers persisted-curve project/canvas refresh via `workflowPersistRefresh.ts` and launches renderer-side Crossplot and Depth Alignment view nodes after their scoped parents complete
- **editor/workflowDepthAlign.ts** — Depth Alignment view-node launcher: resolves the reference/target curves from connected curve inputs or the node's scope-style picks, opens/updates the `depth_align` workspace document (anchors survive same-pair relaunches), and reports plain-language node errors for missing/mismatched picks
- **editor/workflowRunnerClient.ts** — HTTP client for the workflow runner
- **editor/workflowSpecAdapter.ts** — React Flow graph to `WorkflowSpec` adapter
- **editor/runUserNodeFromScope.ts** — user-node execution from a connected Scope node
- **store/index.ts** — store barrel; consumers import selectors from here

## Workflow Backend Nodes (backend/workflow/nodes/)
- **scope.py** — backend/workflow/nodes/scope.py:12
  - Oracle-backed scope execution now supports single `requirement` and multi `requirements[]` configs while keeping the legacy query fallback active
- **ml.py** — backend/workflow/nodes/ml.py
  - Backend workflow adapters for Principal Component Analysis and Cluster Analysis; both consume Scope Oracle feature rows and emit curve/model/summary outputs
- **qc.py** — backend/workflow/nodes/qc.py
  - QC Audit node (`ml_qc_audit`); consumes `scope:scope`, emits `summary:run_summary` plus `clean_scope:scope` (filtered scope copy carrying `split_plan{train_wells, blind_wells, excluded, masked_intervals}` + QC coverage/thresholds in metadata)
- **benchmark.py** — backend/workflow/nodes/benchmark.py
  - Model Benchmark node (`ml_model_benchmark`); consumes `scope:scope` (QC `clean_scope` when wired), emits ranked `summary:run_summary` computed over train wells only with QC-wins coverage ruling
- **regressor.py** — backend/workflow/nodes/regressor.py
  - Train node (`ml_train_regressor`) consumes `scope:scope` + optional `benchmark:run_summary` (inherits `best_algorithm` when algorithm unset) and inherits blind wells from the QC split plan; Predict node (`ml_predict`) consumes `scope` + `model`
- **phit.py** — backend/workflow/nodes/phit.py
  - PHIT node (`phit`); consumes `scope:scope`, emits `result:curve_float` (total porosity) + `matrix_density:curve_float` (RHO_MA_A) + `summary:run_summary` via `services/workflow_phit.py` and `petrophysics/equations/porosity/bateman_konen.py`; per-zone `row_overrides` recompute only their segment (later zones win overlaps)
- **user_node.py** — dynamic backend workflow node for `user_node:{id}`; accepts one `scope` input and executes a verified user-node contract
- **resolveScopedCurveDecision.ts** — curve binding strategy
- **selectScopeDatasets.ts** — dataset selection helper
- **getScopeConsumerHints.ts** — downstream node scope-hint lookup for smart Scope defaults
- **getScopeConsumerConfig.ts** — scope config extraction
- **scopeDrop.ts** — browser drag payload parser + Scope query patching for workflow canvas drops
- **openWellCanvasTab.ts** — open result tabs
- **canvasResultView.ts** — canvas view state
- **buildScopePreview.ts** — scope preview builder
- **formatWorkflowConnection.ts** — connection label formatter

### Connection & Validation
- **features/workflow/editor/connectionValidator.ts** — structural port-type validation (`curve_float`, `scope`, …; not PWLS quantity types)
- **features/workflow/editor/connectionValidator.test.ts** — validation tests

### Node Registry
- **nodes/index.ts** — active node registry; exposes `Scope (Oracle)`, `Vshale`, `PHIT from Density-Neutron`, `Principal Component Analysis`, `Cluster Analysis`, `Crossplot`, `Pickett Plot`, and generic `user_node:{id}` draft registrations while filtering legacy plot-backed workflow nodes
- **nodes/types.ts** — node type definitions
- **nodes/vshale.ts** — Vshale (alias-based)
- **nodes/phit.ts** — PHIT from Density-Neutron (Bateman-Konen; `result` + `matrix_density` curve outputs)
- **nodes/machineLearning.ts** — Machine Learning workflow registrations for PCA and Cluster Analysis with configurable Scope Oracle feature lists and algorithm parameters
- **nodes/diagnostics.ts** — QC Audit (`ml_qc_audit`, emits `clean_scope:scope`) and Model Benchmark (`ml_model_benchmark`, train-wells-only hint) registrations
- **nodes/regressor.ts** — Train Regressor (optional `benchmark:run_summary` input, Benchmark-inherit algorithm option, QC split-plan blind wells) and Predict registrations
- **components/resolveQcSplitPlan.ts** — walks upstream `clean_scope` wires to surface the QC split plan for the Train panel (read-only inherited blinds + manual override)
- **nodes/scope.ts** — Scope Oracle node with `Wells` and `Scope (v1)` outputs
- **nodes/crossplot.ts** — Plot-category Crossplot launcher node with explicit X/Y curve inputs; seeds the existing Crossplot workspace from connected axes, its own outputs, or inherited parent scope
- **nodes/pickett.ts** — Plot-category Pickett Plot launcher node duplicated from Crossplot with R_t/porosity inputs, log-log defaults, auto-scaled porosity limits, and Archie water-saturation line defaults
- **nodes/depthAlign.ts** — Plot-category Depth Alignment (`plot_depth_align`) view node with optional reference/target curve inputs; its bespoke properties/launcher replace the generic auto-adapted palette node (listed in `BESPOKE_PLOT_NODE_TYPES`)
- **nodes/userNode.ts** — generic renderer registration for user-node draft cards keyed by `user_node:{id}`, seeding labels and customization flags from the saved contract when available
- **nodes/userNodeLabel.ts** — shared workflow label resolver that upgrades legacy `User Node <id>` labels to the saved contract name while preserving real custom workflow labels
- **nodes/userNode.test.ts** — coverage for stable user-node workflow registration/config defaults
- **nodes/userNodeLabel.test.ts** — coverage for legacy-label fallback to the saved user-node contract name

### Workflow UI Components
- **fetchBackend.ts** — shared HTTP client for backend API with retries and default headers; src/renderer/lib/fetchBackend.ts, src/renderer/lib/fetchBackend.test.ts
- **components/WorkflowToolbar.tsx** — top execution-mode toolbar
- **components/WorkflowNodePalette.tsx** — dock-hosted palette of draggable categorized workflow nodes, now also listing active valid user nodes as draft cards
- **editor/pipelineTemplates.ts** — drop planners: QC-gated nodes land as Scope → QC → node, scope-hungry compute nodes (`scopeHints.autoAttachScope` + a `scope` input: vshale, phit, physics_prior, ML, QC) land as Scope → node, everything else lands alone; honored by both canvas drop and palette double-click
- **components/WorkflowNodeCard.tsx** — custom React Flow node renderer; user-node cards resolve legacy autogenerated labels back to the saved contract name from the editor cache
- **components/WorkflowNodePortPairRow.tsx** — paired input/output row renderer
- **components/WorkflowRunStatusPanel.tsx** — execution status panel with SSE streaming
- **components/ScopeQueryEditor.tsx** — sectioned guided Scope query editor that composes summary, input, wells, datasets, interval, and preview sections
- **components/ScopeSearchPicker.tsx** — reusable searchable single-select scope picker for zone-dataset selection; internal option clicks now stay stable during open-state transitions
- **components/ScopeInlineMultiSelect.tsx** — reusable collapsible searchable multi-select picker for scope fields; internal option clicks now stay stable during open-state transitions
- **components/ScopePickers.test.tsx** — jsdom regression tests for multi-select summary updates, zone-dataset single-select, and Scope Oracle curve-driven well/dataset narrowing
- **components/scopePickerSummary.ts** — closed-state summary text helper for reconstructed Scope pickers
- **components/ScopeOraclePanel.tsx** — Scope Oracle selection UI; now auto-syncs emitted outputs, hydrates from cached universes during refresh, and labels readiness for one target or multiple downstream nodes when a shared Scope fans out
- **components/CrossplotScopePanel.tsx** — Workflow Crossplot/Pickett properties that mirror the Crossplot left panel with Datasets, Axes Configuration, Reference Lines, and Pickett Archie-line controls backed by inherited workflow scope and node config
- **components/DepthAlignScopePanel.tsx** — Depth Alignment workflow properties: inherited scope summary, scope-oracle-style Wells/Datasets EntityPanels, Reference/Target curve pickers (with connected-input labels), node error surfacing, and an Open Depth Alignment button that runs the node through `runWorkflow`
- **features/crossplot/components/panels/PickettLinesPanel.tsx** — Live Pickett plot panel for toggling saturation lines and editing Rw/a/m/n on the active chart
- **components/ReadinessCard.tsx** — Scope readiness/action card with target-aware copy for one downstream consumer or shared fan-out
- **components/ReadinessCard.test.tsx** — jsdom/server-render coverage for downstream target labels in Scope readiness copy
- **components/UserNodeWorkflowProperties.tsx** — generic workflow properties panel for user nodes; always renders Vshale-style Models/Config tabs, keeps user params in Models, normalizes the card header to a short uppercase title (for example `VShale from SP` → `VSHALE`), routes explicitly declared endpoint params to the inline override preview, batches endpoint param updates into one `params` patch so dropdown source changes persist, and keeps Config save/output-only
- **components/UserNodeParamGroups.tsx** — grouped user-node parameter controls shared by the Models tab, with the same uppercase low-tracking section header style as the main card
- **components/UserNodeScopePreview.tsx** — Vshale-style Scope row preview for user-node Models, with tighter search input spacing, equal-width `minmax(0,1fr)` columns, low-tracking uppercase headers, left-aligned bold data cells, and uniform column gaps
- **components/UserNodeEndpointPreview.tsx** — endpoint-style user-node scope editor for declared min/max-style params, with 9 source options, tighter control sizing, filtered row counts, apply/clear bulk actions, undo/redo history, per-zone propagation stored in `params.endpoint_overrides`, and atomic source/manual/value patching for SP-style clean/shale endpoint dropdowns
- **components/resolveUserNodeEndpointRows.ts** — resolves endpoint-preview rows for user nodes from the declared Curve input requirement, falling back to the legacy Vshale row resolver when no scoped input match is available
- **components/UserNodeEndpointPreviewRows.tsx** — inline declared-endpoint/method row table for endpoint-style user nodes, reusing the shared endpoint value cell behavior with equal-width `minmax(0,1fr)` columns, low-tracking headers, left-aligned bold row values, and uniform column spacing
- **components/UserNodeMethodOverrideCell.tsx** — dynamic method context-menu cell for endpoint-style user-node row overrides, styled to match the bold table-value treatment and humanizing fallback ids like `linear` to `Linear`
- **components/userNodeEndpointConfig.ts** — detects explicit `endpoint: min|max` user-node params without name guessing, captures optional `scope: input:<id>` ownership, seeds source state from contract defaults, and humanizes endpoint-source option labels
- **components/UserNodeParamControl.tsx** — Vshale-style scalar/select/toggle control for user-node workflow parameters, now with uppercase compact labels, tighter input sizing, and endpoint-source labels like `Global P5` / `Default 150`
- **components/userNodePropertiesModel.ts** — helper for deriving user-node method choices, method params, and input-scoped parameter groups
- **components/UserNodeWorkflowProperties.test.tsx** — renderer coverage for method tabs, methodless contracts, normalized uppercase card titles, Models-only params, Scope preview rows, and curve-output naming defaults
- **components/UserNodeEndpointPreview.test.tsx** — renderer coverage for declared endpoint-param source labels, correct curve-input row resolution, row context-menu propagation affordances, filtered bulk-apply override state, SP clean/shale dropdown persistence into workflow `config.params`, and fallback method-label humanization
- **components/scopeOptionMatchers.ts** — mnemonic / measurement match helpers used by Scope/Vshale preview filtering
- **components/scopeQueryTypes.ts** — recovered ScopeQuery interface for wells/datasets/curves/zones
- **components/useScopeOracleSelectors.ts** — cross-filters Scope Oracle well/dataset/curve match lists from requirement-satisfying curve instances, so `Match` on wells or datasets respects the currently selected curve and dataset context
- **components/useScopeOracleEffects.ts** — edge-driven requirement hydration plus fetch/cache management for the Scope Oracle universe; last successful universes are cached by project+requirement to avoid remount flicker in the properties dock
- **components/useScopeOracleOutputsSync.ts** — selection seeding reads the cache-merged universe for exactly the active requirements (never the stale merged state from a previous consumer), so reconnecting Scope reseeds from fresh curves instead of sticking blocked
- **components/scopePhitConnect.test.tsx** — jsdom regression test for the Scope vshale→phit switch: stale gamma selection must reseed to RHOB/NPHI and reach Ready
- **components/scopeOracleRequirements.ts** — requirement matching helpers; non-matching curves stay untagged (no index-0 fallback), so downstream matchers fall back to measurement/mnemonic identity and unrelated curves can never satisfy another node's requirement
- **components/scopeOracleRequirements.test.tsx** — regression test that a gamma curve under density-neutron requirements stays untagged and is never picked as a PHIT input
- **plots/workflow/WorkflowProperties.test.tsx** — jsdom regression coverage that a cached Scope Oracle universe keeps the readiness card stable while the background refresh is still pending
- **components/VshalePropertiesPanel.tsx** — custom Vshale properties panel with GR method/source controls, deferred inline well/zone search, memoized visible rows, filtered row counts, and direct row editing; left click edits manual endpoint values and right click opens row source/method menus
- **components/VshalePreviewRows.tsx** — inline Vshale endpoint editor table with separate `Well` / `Zone` columns, same-row value / method editing, and blue overridden-row highlighting
- **components/VshalePreviewRows.test.tsx** — jsdom regression test for inline Vshale source/method switching, propagation, reset-to-global behavior, and stale-scope guard coverage
- **components/VshaleEndpointValueCell.tsx** — inline GR endpoint cell; left click enters manual numeric edit, right click selects computed sources, supports `Reset to global`, and can propagate the current source selection up/down the filtered table
- **components/VshaleMethodCell.tsx** — inline method cell with right-click equation picker, reset-to-global-method support, and method propagation up/down the filtered table
- **components/VshaleInlineMenu.tsx** — compact inline context menu used by Vshale row editors
- **components/VshaleHistoryButtons.tsx** — inline `Undo` / `Redo` controls for Vshale row override edits
- **components/VshaleBulkButtons.tsx** — inline `Apply filtered` / `Clear filtered` bulk actions for Vshale row overrides
- **components/useVshaleHistoryHotkeys.ts** — keyboard shortcut hook for inline Vshale undo/redo (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`) with input-focus guard
- **components/useVshaleHistoryHotkeys.test.tsx** — jsdom regression test for Vshale undo/redo keyboard shortcuts
- **components/useVshaleOverrideHistory.ts** — local history hook for inline Vshale row override apply/undo/redo
- **components/useVshaleOverrideHistory.test.tsx** — jsdom regression test for Vshale override history
- **components/vshaleConfig.ts** — frontend Vshale config defaults, options, preview-row types, per-row override merge helpers, filtered bulk override helpers, and method labels
- **components/PhitPropertiesPanel.tsx** — custom PHIT properties panel mirroring Vshale (global filtrate/feature/tolerance controls, deferred well/zone search, memoized rows, bulk + undo/redo, per-row RhoMF editing with reset/propagate menus)
- **components/PhitPreviewRows.tsx** — inline PHIT pair table (`Well` / `Zone` / `Density` / `Neutron` / `RhoMF`) with paired-sample counts and overridden-row highlighting
- **components/PhitPreviewRows.test.tsx** — jsdom regression test for typed filtrate edits, down-propagation, reset-to-global, and density-neutron pairing/stale-scope guards
- **components/PhitRhoMfCell.tsx** — inline filtrate cell; left click enters manual numeric edit, right click resets to global or propagates up/down/zone
- **components/resolvePhitRows.ts** — oracle-contract + legacy-query preview-row resolver pairing density and neutron curves per well (same-dataset preferred)
- **components/usePhitStats.ts** — per-row paired density-neutron sample counts within depth tolerance (cached `/curve-data` fetches)
- **components/phitConfig.ts** — frontend PHIT config defaults, preview-row types, and per-row `row_overrides` merge/bulk helpers
- **components/useRowOverrideHistory.ts** — generic row-override apply/undo/redo hook; `useVshaleOverrideHistory.ts` is now a thin alias over it
- **components/vshaleConfig.test.ts** — unit tests for Vshale bulk override helpers
- **components/vshaleStats.ts** — endpoint-stat math helpers and source/value label mapping
- **components/useVshaleStats.ts** — live curve-data-backed endpoint-stat loader for Vshale representative rows; now caches curve-data responses by curve id and reruns only when the actual visible-row signature changes
- **components/resolveVshaleRows.ts** — derive Vshale preview rows from the connected Scope node; rejects stale oracle contracts whose selection/requirement no longer matches the Scope config and otherwise filters datasets/measurements/zones before rendering

### Properties & Config
- **resolveAutoBindings.ts** — project-browser curve matching helper for node input auto-binding

## Workflow Plot Integration
- **Workflow plot registration** — src/renderer/features/workflow/panels/index.ts
- **Workflow properties panel** — src/renderer/features/workflow/panels/WorkflowProperties.tsx:1, now routes selected workflow nodes through `WorkflowNodeProperties` so custom Scope/Vshale panels render
- **Workflow properties tabs** — src/renderer/features/workflow/panels/WorkflowPropertiesTabs.tsx:6
- **Workflow node properties** — src/renderer/features/workflow/panels/WorkflowNodeProperties.tsx, routes user nodes to the generic contract-driven Models/Config panel
- **Workflow node hints** — src/renderer/features/workflow/panels/WorkflowNodeHints.tsx:7
- **Workflow scope preview** — src/renderer/features/workflow/panels/WorkflowScopePreview.tsx:11
- **Workflow node config field** — src/renderer/features/workflow/panels/WorkflowNodeConfigField.tsx:8
- **Workflow binding section** — src/renderer/features/workflow/panels/WorkflowBindingSection.tsx:8
- **Workflow output config section** — src/renderer/features/workflow/panels/WorkflowOutputConfigSection.tsx:8
- **Workflow graph view** — src/renderer/views/WorkflowView.tsx:38
- **Plot registry helpers** — src/renderer/features/index.ts:24 (`getPlotsByGroup` excludes `workflow` from Plot menus), src/renderer/features/index.ts:33 (`getWorkflowNodes`)
- **Data Coverage pane** — src/renderer/features/data-coverage/plotRegistration.ts:1; per-well vertical SVG coverage view with curve depth bars, valid-sample opacity, formation-top intervals, and reported log range; opened from the Project Browser Coverage node
- **DataCoveragePlot.tsx** — fetches `/project/coverage` plus formation tops, bounds the max-to-min depth axis to all active well datasets, and renders the reference-style depth strip, stratigraphy column, curve tracks, dotted log coverage, and validity legend
- **DataCoverageProperties.tsx** — per-well coverage pane properties summary
- **Depth Alignment pane** — src/renderer/features/depth-align/plotRegistration.ts (`depth_align`, Analysis group); manual tie-point alignment with reference/target pickers (or curve drops from the project browser), live warped overlay, and save through `POST /depth-align/save`; see "Depth Alignment (manual tie-point)" below
- **Properties router** — src/renderer/properties/PropertiesRouter.tsx:27 routes `workflow_node` context
- **Canvas properties panel** — src/renderer/properties/panels/CanvasPropertiesPanel.tsx:8 resolves curve/track selection up front and computes fill handlers before any fallback render so the panel never changes hook count when selection context disappears
- **Workflow delete sync** — `WorkflowView.tsx` removes deleted React Flow nodes from store in `onNodesDelete`
- **Workflow canvas sizing** — workflow nodes use persisted pixel width (`widthPx`) with inheritance

## Canvas Engine (features/canvas-engine/)
- **CrossplotEngine.ts** — Main class (85 lines)
  - crossplotEngineInit.ts, crossplotEngineEvents.ts, crossplotEnginePointerEvents.ts
  - crossplotEngineWheelEvents.ts, crossplotEngineKeyboardEvents.ts
  - crossplotEngineRenderCore.ts, crossplotEngineSelections.ts, crossplotEngineTypes.ts
  - CrossplotEngineOptions.ts, crossplotEngineInit.ts
- **CanvasEngine.ts** — Main class
  - CanvasEngineCore.ts, CanvasEngineEvents.ts
  - CanvasEngineSetup.ts, CanvasEngineState.ts, canvasEngineInternals.ts
  - CanvasInteractions.ts, CanvasRenderer.ts
  - canvasHandleMouseLeave.ts, canvasHandleMouseMove.ts
  - canvasHandlePointerDown.ts, canvasHandleWheel.ts
- **CurveTrack.ts** — Track rendering
  - curveTrackBuildRefSegments.ts, curveTrackGridPositions.ts, curveTrackHitTest.ts
  - curveTrackRenderFillBetween.ts, curveTrackRenderGrid.ts, curveTrackRenderHeader.ts
  - curveTrackTypes.ts, curveTrackUtils.ts
- **DepthTrack.ts** — Depth track rendering
  - DepthTrackBackground.ts, DepthTrackConstants.ts, DepthTrackLabels.ts
  - DepthTrackMinimap.ts, DepthTrackRenderer.ts
- **CrossplotViewport.ts** — Viewport management
  - crossplotViewportZoomPan.ts, crossplotCoordTransform.ts
  - pixelToX.ts, pixelToY.ts, xToPixel.ts, yToPixel.ts
- **Scene Builder** — crossplotSceneBuilder/
  - buildSceneHierarchy.ts, calculatePlotBounds.ts, createGraphics.ts
  - createPixiApp.ts, createShapeTexture.ts, setupInteraction.ts
  - setupResizeObserver.ts, updateMask.ts
- **Drawing Modules** — crossplot*Draw.ts
  - crossplotAxisDraw.ts, crossplotGridDraw.ts, crossplotHistogramDraw.ts
  - crossplotOverlayDraw.ts, crossplotPointDraw.ts, crossplotPreviewRenderer.ts
- **Selection Modules** — apply*Selection.ts, crossplotSelectionTools.ts
  - applyBoxSelection.ts, applyBrushSelection.ts, applyPolygonSelection.ts
  - crossplotSelectionTools.ts, crossplotSpatialIndex.ts
- **Utility Modules** — crossplot*Utils.ts
  - crossplotAppearanceUtils.ts, crossplotColorUtils.ts, crossplotFilterUtils.ts
  - crossplotGeometryUtils.ts, crossplotThemeUtils.ts, crossplotTickUtils.ts
  - crossplotWellRenderer.ts, crossplotUtils.ts

## Canvas Hooks (features/canvas/hooks/)
- **useCanvasEngine/** — engineInit.ts, engineSelectionEffects.ts, engineSyncEffects.ts, index.ts, types.ts
- **useCanvasViewport/** — usePlottedDepthRange.ts, useFullDepthRange.ts (full shallowest→deepest dataset range under the plotted wells), usePrimaryWell.ts, useViewportClamp.ts (auto-fits the viewport to that range)
- **useCanvasSelectors/** — useCanvasSelectors.part1.ts, useCanvasSelectors.part2.ts
- **useCurveFill/** — fillHelpers.ts, mixHex.ts, types.ts, useCurveFillLogic.ts
- **useBaselineDrag/** — useBaselineDragStart.ts, useBaselineDragTypes.ts, useBaselineDragUpdate.ts
- **useCanvasCallbacks/** — useCanvasCallbacksCurve.ts, useCanvasCallbacksTrack.ts, useCanvasCallbacksTypes.ts
- **Dataset drop** — dropDatasetHandler.ts, dropCurveHandler.ts
- **useTrackReorder/** — useTrackReorderDragStart.ts, useTrackReorderTypes.ts, useTrackReorderUpdate.ts
- **useContextMenuHandlers/** — useContextMenuHandlers.ts, useContextMenuHandlersWell.ts, useContextMenuHandlersTypes.ts
- **useCanvasKeyboard** — useCanvasKeyboardActions.ts, useCanvasKeyboardNavigation.ts, useCanvasKeyboardShortcuts.ts
- **useCanvasEffects** — useCanvasMountEffects.ts, useCanvasUpdateEffects.ts, useCanvasCleanupEffects.ts
- **loadCanvasData** — loadCanvasCurves.ts, loadCanvasDatahelpers.ts, loadCanvasMetadata.ts
  - `loadCanvasMetadata.ts` now refreshes a well’s cached `/curves` catalog whenever the active canvas references a `curve_id` missing from the cache, preventing overwritten workflow outputs from being stripped as stale before they render
  - `loadCanvasData.ts` also exports `resetCanvasDataCache()`, and `useCanvasData.ts` now uses a dedicated reload token so `clastos:well-loaded` invalidates cached curve payloads and reruns the data-loading effect instead of only repainting stale in-memory traces
- **Curve drop metadata** — fetchDropCurveMetadata.ts, fetchDropCurveMetadata.test.ts
- **Data errors** — canvasDataErrors.ts
- **Other hooks** — useBaselineDrag.ts, useCanvasData.ts, useCanvasData.test.tsx, useCanvasDragDrop.ts, useTrackResize.ts

## Canvas Views (src/renderer/views/)
- **WellCanvasView.tsx** — Plot entry (~15 lines); composes bootstrap + session hooks
- **useWellCanvasBootstrap.ts** — plot instance, stores, assign-canvas effect (`assignFreeCanvasOrCreateEmpty`: free canvas or `createCanvas`, never reuse `canvases[0]` when all ids are taken), refs (~68 lines)
- **useWellCanvasSession.ts** — canvas data/engine/interaction hooks; now also wires zone creation mode, zones-track context menu actions, and zonation dataset drops (`src/renderer/views/useWellCanvasSession.ts:26`)
- **WellCanvasEmptyState.tsx** — empty canvas drop zone (~37 lines)
- **WellCanvasMainLayout.tsx** — CanvasViewport + CanvasOverlay shell (~20 lines)
- **wellCanvasCurveMetadata.ts** — WellCanvasCurveMetadata type for drag/drop metadata
- CanvasViewport.tsx, CanvasOverlay.tsx
- WellContextMenu.tsx, TrackContextMenu.tsx, CurveContextMenu.tsx
- useWellCanvasViewState.ts, useCanvasViewSelectors.ts
- useCanvasViewLayoutSelectors.ts, useCanvasViewMiscSelectors.ts

## Canvas 1.0 (features/canvas-1.0/) — preview, side-by-side with classic canvas
- **plotRegistration.ts** — `canvas_1_0` registration ("Canvas 1.0", Logs group); classic `well_canvas` untouched
- **types.ts/host.ts** — document model re-exported from canvas-engine; `CanvasHost` seam (mount/destroy/setters/cursor subscription)
- **store/** — `canvas1Store.ts` (documents/open/save state; 514 lines), `canvasPersistence.ts` (debounced drain-loop save engine), `loadDocumentCurveData.ts` (catalog-first curve loading: open replaces the cache, reload merges), `viewportFit.ts` (auto-fits the viewport to the full dataset range under the well)
- **api.ts** — same `/canvases` + `/curve-data` endpoints as classic canvas
- **render/** — `pixiHostContext.ts` (shared palette/layout types/RenderContext), `pixiStaticHost.ts` (host lifecycle + render loop + hit testing, 358 lines), `pixiWellLayout.ts` (well grouping/x-offsets), `pixiDepthTrack.ts` (depth track renderer), `pixiTracks.ts` (curve/zone track drawing: grids, shading strips, fill modes, polylines), `pixiOverlays.ts` (selection bands, tops, crosshair, separators), `scales.ts`, `fillSegments.ts`
- **components/** — `Canvas1View` (picker, loading/error/empty states, gesture wiring; 234 lines), `Canvas1Toolbar`, `Canvas1Properties` (document/track/zones sections), `Canvas1CurveSection` (curve/shading properties), `Canvas1ContextMenu`, `Canvas1JumpDialog`
- **hooks/** — `useCanvas1HostSync.ts` (Pixi host lifecycle + store→host sync), `useCanvas1Drops.ts` (curve/zonation drop handling), `useCanvas1Zones.ts`, `useCanvas1Gestures.ts`
- Contract + parity tracking: plans/Canvas_1.0_decisions.md, plans/Canvas_1.0_parity_checklist.md
- **WelcomeScreen.tsx** — App landing page (68 lines)
- **SettingsView.tsx** — Settings root shell
  - ProjectSettingsSection.tsx (GeneralSettings.tsx, UnitsSettings.tsx, AdvancedSettings.tsx)
  - WorkspaceSettingsSection.tsx (ThemeSettings.tsx, BehaviorSettings.tsx, DevSettings.tsx)
  - DeveloperSettingsSection.tsx (DevPwlsSyncPanel.tsx, DevCurveDefaultsPanel.tsx, DevAutoLayoutPanel.tsx)
  - projectSettingsTypes.ts, workspaceSettingsTypes.ts, devSettingsTypes.tsx

## Loading Feature (features/loading/)
- **Components** — ConfirmedState.tsx (LoadSummaryCard.tsx, FileList.tsx, LoadActions.tsx)
- **Data Quality** — DataQualityPanel.tsx (QualityMetrics.tsx, QualityWarnings.tsx)
- **Types** — types.ts (LasCurveData, LasCurve, LasWellMetadata, LasParserResult, etc.)

## Import Wizard (features/import-wizard/) (NEW)
- **types.ts** — resolver/result vocabulary mirrored from backend recovery
- **api.ts** — HTTP client for `/project/inventory`, `/resolve/*`, `/import/*`, and `/measurements`
- **index.ts** — public exports
- **store/importWizardStore.ts** — wizard state (file, parsed data, mappings, validation, fingerprint, commit)
- **components/ImportWizardPanel.tsx** — overlay shell, file drop, validation summary, duplicate warning
- **components/ColumnMappingGrid.tsx** — column-to-measurement mapping grid with approve/skip actions

## Recovery Additions (2026-04-14)
- **backend/database/seed_pwls/__init__.py** — PWLS seeding that prefers repo-root `PWLS/` bundle, falls back to legacy `backend/database/data/`, then to a built-in minimal subset
- **backend/database/tables/tables_catalog.py** — Layer 0 catalog table creation plus legacy-column migration/backfill for recovered PWLS tables
- **backend/services/measurement_resolver.py** — column-to-measurement resolver cascade: exact alias → normalized alias → PWLS bridge → token guess → synthetic-prefix strip (LFP_DT → DT, unit-gated) → description+unit match (phrase-match a human channel description, with slowness disambiguation and vendor synonyms, gated by a QC/tool blocklist and a unit-family check) → native PWLS identity (a real PWLS property with no curated code becomes a native ClastOS measurement keyed by the property slug; curated codes always win) → unresolved
  - **Reviewed alias outranks a seed row.** One mnemonic can carry several PWLS properties across vendors, and vendor `company_code` order is arbitrary. NPHI is both a generic `porosity` and a specific `thermal neutron porosity`; the generic one sorted first and neutron logs were being handed the vague `porosity` code. A candidate whose PWLS property carries an approved `semantic_alias_reviews` row is now promoted over one that only has a `measurement_pwls_map` seed row, so NPHI/NPHU/TPHI resolve to `neutron_porosity` per ProductBible:1860. Mnemonics with no reviewed candidate keep the row they always got
  - **Porosity codes are not interchangeable.** `porosity` stays correct for core/lab and interpreted total porosity (PHIT/PHITC, and lab `Porosity` via the alias table before the bridge); `effective_porosity` and `neutron_porosity` remain distinct. The inventory layer relies on this — it never substitutes one for another
  - **Determinism is required, not incidental.** Every PWLS candidate query carries an explicit `LOWER(property_name)` tiebreaker because `company_code` ties are not a total order. Without it the same mnemonic resolved differently between runs (20–59 of 41,489 mnemonics), which made `inventory_semantics` an unreliable audit record of what a file contained
- **backend/database/seed_pwls/synthetic_prefix_map.py** — curated base-token → measurement map for synthetic-prefix mnemonic families (LFP_*), disambiguated by unit so PR (dimensionless) is a poisson ratio while PRESS (bar) is a pressure
- **backend/services/digital_log_inventory.py** — also attaches PWLS acquiring-tool provenance to each persisted curve: a single bulk lookup over the asset's distinct mnemonics (`pwls_curve_tool_map` → `pwls_tools`: tool code, marketing name, generic type, logging method), surfaced as `pwls_tools` per well/measurement in the matrix
- **backend/database/seed_pwls/native_concepts.py** — curated description-keyword → native-measurement concepts (word-boundary matched, unit-gated) for recurring channels with no PWLS property: flags (`*_FLAG`→`flag`), EM/CRIM resistivity attenuation & phase, drilling/mud/gas/ECD; plus mnemonic-pattern concepts (`RA*`→attenuation_resistivity, `RP*`→phase_shift_resistivity) for opaque composite tags. Returns a native ClastOS code (registered on first use)
- **backend/services/unit_conversion.py** — measurement-aware unit normalization
- **backend/services/well_inventory.py** — comprehensive per-well archive inventory: data categories (from the archive's directory taxonomy), resolved curve count/list, acquiring tools, evidence-based special-log detection, core/tops availability, documents/tables, depth coverage, and quality gaps. Data-bearing wells are the primary view; interpretation/document material is grouped into a clearly-labeled `analysis_queue` (available for optional PDF analysis and typed-record import) instead of being presented as loadable wells
- **backend/services/facies_tops.py** — reads the machine-readable interpretation workbooks (`05.PETROPHYSICAL INTERPRETATION/*Facies*.xlsx`) into per-well depth-bounded facies/lithology intervals; the distinct interval boundaries are the depositional/lithologic tops. Surfaced as *available* typed interval data (staged, never committed), unlike the narrative+figure biostrat/formation-pressure PDFs which yield almost no structured tops
- **backend/services/dataset_validation.py** — range validation using `curve_health_defaults`
- **PWLS/** — checked-in PWLS vendor bundle (`companies.json`, `tools.json`, `curves.json`, `curvesByTool.json`, `properties.json`, `loggingMethods.json`, `toolClasses.json`) used by `backend/database/seed_pwls/__init__.py`
- **backend/tests/test_catalog_table_migrations.py** — regression coverage for upgrading older PWLS catalog table shapes
- **backend/loaders/las_header_parser.py** — LAS mnemonic fallback into `measurement_resolver`
- **src/renderer/features/app/components/MainLayout.tsx** — alternate shell path; mounts `ImportWizardPanel` and `AgentPanel`, but the current app entry does not route through it
- **src/renderer/features/app/components/Toolbar.tsx** — toolbar import entry point
- **src/renderer/features/project-browser/components/ProjectContextMenu.tsx** — well-level import action

## Shared Components (src/renderer/components/)
- **TopNav.tsx** — primary top navigation; Workflow opens from dedicated button (`src/renderer/components/TopNav.tsx:5`)
- **TopNavPlotMenu.tsx** — Plot dropdown menu (Workflow excluded)
- **CanvasFolder.tsx** — CanvasFolderHeader.tsx, CanvasList.tsx
- **ProjectBrowser.tsx** — well canvas list filtered by `persistedCanvasIds` (see `useProjectBrowserOpenActions.ts`); now fills the full dock tab width instead of keeping the old fixed-width inner sidebar shell
- **ProjectBrowserDock.tsx** — now hosts `Explorer | Palette | Zones` tabs and routes the workflow node palette into the left dock based on the active workspace tab
- **activeWorkspaceTab.ts** — extracts the selected FlexLayout tab id/component from the active workspace layout so dock UI can react to the focused plot
- **ProjectBrowserDock.test.tsx** — jsdom coverage that the dock exposes a Palette tab and passes the active workflow id through to the palette
- **activeWorkspaceTab.test.ts** — coverage for active-tab extraction from FlexLayout workspace JSON
- **PropertiesDock.tsx** — PropertiesDockContent.tsx, CanvasPropertiesWrapper.tsx
- **PropertiesDockContent.tsx** — scroll container for long properties tabs before routing to node/canvas property views
- **DocumentPane.tsx** — DocumentTabBar.tsx, DocumentRenderer.tsx, DocumentPaneLaunchButtons.tsx
- **EPSGDropdown.tsx** — EpsgDropdownPanel.tsx, EpsgRow.tsx, EpsgSearchList.tsx, epsgDropdownLogic.ts
- **Other** — AppShell.tsx (current live shell; mounts `TopActions` and the visible `AgentPanel`), TopActions.tsx (current visible top-right purple agent button), NewProjectPanel.tsx, ProjectsHomeSetup.tsx, UnitSystemToggle.tsx
- **Hooks** — useDockResize.ts, useNewProjectForm.ts
- **App startup** — `useAppInitialization.ts` restores the stored `currentProjectPath` once at startup (ProductBible D-070 holds); canvas state resets when no project is open (`src/renderer/hooks/useAppInitialization.ts:8`)
- **App loading gate** — `App.tsx` shows a restoring-session screen while project re-open is in progress (`src/renderer/App.tsx:11`)

## Petrophysics Equations (backend/petrophysics/equations/vshale/)
- **__init__.py** — method registry for workflow Vshale execution
- **base.py** — IGR normalization and NaN preservation helpers
- **gr_linear.py** — Linear GR-Vshale relationship
- **larionov_old.py** — Larionov (older rocks)
- **larionov_young.py** — Larionov (younger rocks)
- **clavier.py** — Clavier equation
- **steiber.py** — Steiber equation
- Each method file exports `compute(igr: np.ndarray) -> np.ndarray`

## Depth Alignment (manual tie-point)

Manual depth alignment ships as the `depth_align` Analysis plot: pick a reference
and a target curve from the same well (toolbar pickers or by dragging curves in
from the project browser), add tie points (click reference track, then target
track), drag/delete handles, watch the live warped overlay, and save
the aligned target as a new curve. The same view is the intended "Modify"
surface for the future Depth Shift (DTW) workflow node, so anchors/warp
semantics are shared.

- **Tie-point warp (authoritative)** — backend/petrophysics/depth_align/warp.py; piecewise-linear map between tie points, constant shift outside them, bracketed interpolation on the real depth axis (non-uniform sampling safe), null samples fall back to the non-null neighbour; `prepare_anchors` rejects folded/duplicate/non-finite tie points
- **Preview twin** — src/renderer/features/depth-align/warp.ts; renderer needs 60fps preview, backend owns the saved full-resolution result; numeric test vectors are mirrored 1:1 in backend/tests/test_depth_align_warp.py and src/renderer/features/depth-align/warp.test.ts — change both together
- **Save service** — backend/services/depth_align.py; loads full-resolution curves, warps onto the reference depth grid, writes through `services/workflow_curve_output` (lineage → target curve, default dataset "Aligned Logs", default name `{TARGET}_ALIGNED`, overwrite keeps the version chain), audit action `depth_align`
- **API route** — backend/api/depth_align.py (`POST /depth-align/save`, router registered in backend/api/registry.py); plain-English 400/404 validation errors
- **Plot registration** — src/renderer/features/depth-align/plotRegistration.ts; registered in src/renderer/features/index.ts (`depth_align`, menuGroup Analysis); the app top nav (src/renderer/components/TopNav.tsx) opens a fresh empty alignment session next to User Nodes, replacing the former Dashboard placeholder
- **Workflow node** — src/renderer/features/workflow/editor/nodes/depthAlign.ts (`plot_depth_align`, Plot category, optional reference/target curve inputs); properties use the scope-oracle structure (inherited scope summary + Wells/Datasets EntityPanels + reference/target curve pickers) in components/DepthAlignScopePanel.tsx, and launching runs the node through editor/runWorkflow.ts → editor/workflowDepthAlign.ts, which resolves the pair (connected inputs win, then node picks by id/name), opens/updates the `depth_align` workspace document, keeps anchors when the pair is unchanged, and surfaces plain-language node errors; `depth_align` is listed in `BESPOKE_PLOT_NODE_TYPES` so the palette never shows the generic auto-adapted node
- **View** — src/renderer/features/depth-align/DepthAlignPlot.tsx (toolbar, tools, save flow, explorer drag-and-drop), DepthAlignCanvas.tsx (SVG tracks + pointer gestures, `dropSlotForX` column hit test), DepthAlignProperties.tsx (curve pair, DTW / Optimized-DTW settings tabs, save destination; tie points stay on the canvas and are not listed in the panel), alignGeometry.ts (viewport/hit math, unit tested)
- **Optimized-DTW** — src/renderer/features/depth-align/optimizeDtw.ts behind the typed dtwBridge.ts façade; AUTO-DTW remains the manual path, Optimized-DTW sweeps the prominence/spacing/window/max-shift ranges per interval, seeds the matcher with a cross-correlation `shiftBias` so quasi-repetitive fabric does not tie onto the one-period alias, scores candidates with warped-vs-reference correlation + tie coverage + stretch consistency, merges monotonic anchors, and reports the optimized score against the current AUTO-DTW settings. Search ranges live in DepthAlignDtwOptimizeSettings (`dtwOptimize` on the plot config) and render in the Properties "Optimized-DTW" tab
- **Anchor review (replaces assist)** — `backend/anchor_review/` package + `POST /depth-align/review`; see docs/ANCHOR_REVIEW_ARCHITECTURE.md. The legacy agentic assist (`/depth-align/assist`) was removed.
- **Explorer drag-and-drop** — curves dragged from the project browser (`CURVE_DRAG_MIME` from src/renderer/shared/types/drag.ts) drop onto the REFERENCE / TARGET tracks (column under the pointer wins, otherwise the first empty slot); the dropped curve's well always wins, so a counterpart curve from another well is cleared with an explanatory message — both curves must belong to one well
- **Tests** — backend/tests/test_depth_align_api.py + backend/tests/fixtures/depth_align.py; src/renderer/features/depth-align/DepthAlignPlot.test.tsx (tie points, save flow, explorer drag-and-drop slot routing/highlighting/same-well clearing), DepthAlignPlot.optimize.test.tsx (Optimized-DTW applies per-interval ties and surfaces plain-English failures), optimizeDtw.test.ts (candidate grid, interval partition, per-interval shift recovery, baseline scoring); src/renderer/features/workflow/editor/workflowDepthAlign.test.ts (launch resolution, anchor preservation, panel launch); src/renderer/components/TopNav.test.tsx (top-nav button opens the empty plot)
- **Anchor review (VLM-assisted)** — `backend/anchor_review/` package (critic, proposer_numeric, render, vlm_client, schema, prompts, snapper, pipeline, probe, edit_log, eval, config, types, warp); `POST /depth-align/review` in backend/api/depth_align.py; frontend `src/renderer/features/depth-align/reviewApi.ts` + "Review anchors" button and suggestion panel in DepthAlignPlot.tsx. See docs/ANCHOR_REVIEW_ARCHITECTURE.md.

## Sonic Processing Lab

Waveform formatting from already-loaded DLIS files plus slowness-time-coherence
processing, as the `sonic_lab` Analysis plot and two workflow nodes. Full detail:
[`docs/SONIC_PROCESSING_LAB.md`](SONIC_PROCESSING_LAB.md).

- **Compute** — backend/petrophysics/acoustic/ (`params.py`, `stc.py`, `modes.py`, `picks.py`, `mstc.py`); a direct port of `~/Side_Projects/PINN/Acoustic_Processing/build_main_stc_RT_fast.py`, R/T modes only. `mstc.py` is the waveform-array gather layer: `MstcConfig` resolves NRSA 3/5/7/9/11/Full, `gather_mstc_matrix` returns the `(NRSA, n_samples)` R- or T-mode matrix plus its `z_out`, and T-mode follows the receiver trajectory diagonal across the active firings. Boundary depths raise `MstcBoundaryError`; the gather never pads or repeats shots.
- **Cache** — backend/services/acoustic_store.py; `.npy` waveforms/depth/vendor curves under `<project>/acoustic_cache/<key>/` with a sha256+size+mtime `manifest.json`
- **DB waveforms** — `/load/commit` stores every multi-sample DLIS channel compactly in the `waveform_channels` project table (services/waveform_store.py); `services/waveform_lab.py` `list_waveform_sources` returns the nested wells → datasets → channels catalog for `GET /sonic/database`, and `waveform_cache_from_dataset` rebuilds the in-memory `AcousticCache` contract from those rows, so the lab can process waveforms without the original DLIS on disk; database runs pass the cache straight to the job (no cache directory)
- **Orchestration** — backend/services/workflow_acoustic.py (params whitelist with camelCase aliases, run, curve shaping, projection encoding, uploads, `resolve_dataset_source` / `open_cache_for_source` for database sources)
- **Jobs** — backend/services/acoustic_jobs.py; chunked process pool (fork when available, spawn when frozen), cooperative cancel, bounded run retention, optional in-memory cache for database sources
- **Nodes** — backend/workflow/nodes/acoustic.py (`acoustic_format`, `acoustic_stc`); `acoustic_format` resolves the loaded DLIS from the scope well and gates on tool metadata plus channel geometry; `acoustic_stc` is async by default so `/workflow/run` does not hold the DB lock for a full log
- **API** — backend/api/sonic_lab.py, registered in backend/api/registry.py; `GET /sonic/database` lists loaded waveforms, and requests accept `datasetId` (+ optional `waveformChannel`) as an alternative to `vaultFileId` / `tempId`
- **Renderer** — src/renderer/features/sonic-lab/ (reference-style dashboard: gather, paired R/T coherence maps, projection profile, paired depth log tracks, full control rail, `sonicDisplay.ts` display math, `components/DatabaseWaveformPicker.tsx` for the linked well/dataset/channel source picker); workflow registrations in editor/nodes/acoustic.ts
- **Gate** — backend/tests/test_petrophysics_acoustic_fixtures.py compares against fixtures generated by executing the original script; regenerate with `scripts/make_acoustic_fixtures.py` under the PINN virtualenv

## Backend Services (backend/services/)
- **db_orchestrator.py** — async singleton queue for serialized DB tasks; now recreates its queue/worker per event loop so repeated FastAPI `TestClient` startup/shutdown cycles do not fail teardown with cross-loop `asyncio.Queue` binding errors
- **curve_metadata.py** — well/dataset/curve metadata queries
- **curve_data.py** — curve data and depth-range queries
- **workflow_scope.py** — M1 scope resolution against wells, datasets, aliases, and formation_tops
- **workflow_vshale.py** — Vshale workflow execution; now honors `gr_min_source` / `gr_max_source`, manual endpoint inputs, and full-row endpoint overrides during workflow runs
- **workflow_ml.py** — shared ML workflow execution service that builds Scope Oracle feature matrices, aligns curves by nearest depth tolerance, applies missing-value handling/standardization, and runs PCA or clustering
- **workflow_vshale/scope_rows.py** — filters shared multi-requirement Scope contracts down to the Vshale input requirement before calculation
- **workflow_vshale_endpoints.py** — shared Vshale endpoint-source resolution for manual/default/stat/global endpoint selection, full-row override lookup, and shorthand `gr_min` / `gr_max` normalization; plus `zone_config`/`zone_override` for per-zone patch resolution (well:full fallback, untouched zones resolve well-level)
- **workflow_vshale_config.py** — normalizes shorthand Vshale config into the existing endpoint-source/manual shape before workflow execution
- **workflow_phit.py** — PHIT workflow execution; pairs density + neutron per well on density depths, honors global `rhoMf` plus per-row `row_overrides` (`{well_id}:{zone_id}` / `{well_id}:full`, same keys as the node config); overridden zones are recomputed per segment with `zone_details` in the summary, untouched zones keep well-level values
- **petrophysics_operator/** — agent-facing orchestration package that resolves GR-capable wells, builds one single-well Vshale workflow spec per target, executes the runs, and aggregates an operator-level summary
  - `models.py` — Pydantic input/output contracts for the operator (`VshaleOperatorInput`, `OperatorSummary`, failures, per-well results); input accepts well names or UUIDs and forbids unknown fields
  - `discovery.py` — active-well selection plus GR-capable target discovery using the existing scope oracle; resolves explicit target tokens by well UUID or exact well name
  - `specs.py` — Vshale workflow-spec builder for operator-driven single-well runs
  - `runner.py` — executes one operator-built Vshale spec and converts the workflow record into a per-well operator result
  - `service.py` — public `calculate_vshale(...)` entrypoint that batches wells and aggregates final status
- **workflow_curve_output/** — M1 workflow curve persistence into datasets/curves/curve_data; overwrite conflict handling now deactivates all active same-well/same-name duplicates before inserting the new active curve; `output_config` can override `curve_type` / `processing_note`
- **depth_align.py** — manual depth alignment save: loads full-resolution reference/target curves, warps the target onto the reference grid via petrophysics/depth_align, and writes through workflow_curve_output with lineage to the target curve (default dataset "Aligned Logs", default name `{TARGET}_ALIGNED`, overwrite keeps the version chain); audits action `depth_align`
- **dataset_naming.py** — shared dataset-name allocator; suffixes are now based only on project-browser-visible sibling datasets so soft-deleted or empty active `Vsh_Results` rows do not force `_2` / `_3`
- **commit_helpers.py** — shared curve bulk-insert and project/user context helpers
- **tests/test_dataset_naming.py** — regression coverage for visible-only dataset suffix allocation
- **tests/test_petrophysics_operator_success.py** — service-level success coverage for single-well, single-well-name, and all-wells Vshale orchestration, including `/projects/wells` visibility of saved `Vsh_Results` curves
- **tests/test_petrophysics_operator_failures.py** — service-level failure coverage for `no_data` and explicit missing-GR well reporting
- **tests/test_workflow_vshale_shorthand.py** — regression coverage proving shorthand `gr_min` / `gr_max` maps to the same workflow summary outputs as the legacy manual-endpoint path
- **tests/test_workflow_vshale_scope_filter.py** — regression coverage for one Scope feeding multiple requirements while Vshale consumes only gamma-ray rows

## Electron Main Process (src/main/)
- **main.ts** — Entry point (90 lines)
- **backendManager.ts** — Backend lifecycle management
- **backendUtils.ts** — Port finding, health check, HTTP utils
- **pythonResolver.ts** — Python executable discovery
- **preload.ts** — Context bridge

## Backend App/Test Harness
- **backend/thread_guard.py** — single-thread guard for OpenMP-adjacent runtimes (`OMP_NUM_THREADS`, `OPENBLAS_NUM_THREADS`, `MKL_NUM_THREADS`, `VECLIB_MAXIMUM_THREADS`, `NUMEXPR_NUM_THREADS` forced to `1` plus torch/threadpoolctl runtime caps); imported first by `backend/main.py`, `backend/main_packaged.py`, and `backend/tests/conftest.py`, with `CLASTOS_ALLOW_THREAD_OVERRIDE=1` as the opt-out
- **backend/main.py** — FastAPI startup/shutdown; pytest runs now skip PWLS background sync and the janitor loop when `CLASTOS_DISABLE_BACKGROUND_TASKS=1` so repeated `TestClient` sessions do not pay irrelevant background-task overhead
- **backend/tests/conftest.py** — shared backend fixtures; `las_parser_db` is no longer `autouse`, curves/crossplot seeds now use `lightweight=True`, and read-only curves/crossplot clients are reused at module scope to reduce repeated project/bootstrap cost
- **backend/tests/test_main_startup.py** — regression coverage for disabling background startup tasks in tests

## External Agent Workspace (MCP)

Read-only terminal access to the live app for off-the-shelf harnesses (Pi CLI).
The in-app chat panel stays primary; writes and approvals stay in-app.
Setup and user guide: [`docs/external-agent-workspace.md`](external-agent-workspace.md).

- **backend/api/mcp_server.py** — FastMCP server with 8 tools (6 read-only: `get_open_project`, `get_canvas_context`, `list_wells`, `search_objects`, `get_object_details`, `list_links`; plus `propose_change` and `check_proposal` for the proposal queue); project scoping via `backend/ontology/` `resolve_project_id`; plain-English `{"error"}` failures. Stateless HTTP + JSON responses, loopback-only DNS-rebinding hosts. Built fresh per lifespan entry (`build_mcp_http_app`) because the session manager runs once per instance.
- **backend/api/proposals.py** — proposal queue routes (`POST /proposals`, `GET /proposals/pending`, `GET /proposals/{id}`, `POST /proposals/{id}/decision`); registered in `api/registry.py`. Validation errors → 422 with plain English.
- **backend/services/proposals.py** — proposal storage, validation, and accept-apply: zone proposals replay one canvas-style zone creation per interval (split/merge/rename ops) into a new `zonation` dataset; creations and decisions audit-logged (`agent_action` true on propose, false on decide).
- **backend/database/tables/proposals/** — `agent_proposals` table (well-scoped, no `project_id`, like zone datasets); wired into `init_schema` so new and existing project DBs gain it on open.
- **src/renderer/features/agent/proposals/** — proposal queue client: `proposalsApi.ts`, Zustand `useProposalStore.ts` (5s polling while a project is open), `ProposalDecisionCard.tsx` (accept/reject/modify with inline interval editing, floating card), `openProposalWell.ts`, `applyAcceptedProposal.ts` (shows the applied dataset via `syncZoneDatasetToCanvas`).
- **src/renderer/features/canvas/zones/ProposalZonesOverlay.tsx** — pending zone proposals as purple DOM bands on matching zones tracks (reuses `zoneViewMath`); composed into the zones overlay by `useCanvasZones.tsx`, which also starts proposal polling.
- **backend/main.py** — mounts the server at `/mcp` (a Starlette sub-app, not an APIRouter, so it cannot live in `api/registry.py`); lifespan swaps in a fresh build and enters its lifespan explicitly (the custom `lifespan=` replaces Starlette's default router lifespan).
- **backend/mcp_bridge.py** — stdio↔HTTP relay so pi's static `mcp.json` reaches the per-launch port; resolves `~/.clastos/backend.port`, verifies `/health`, forwards tools/list + tools/call only.
- **src/main/backendPortFile.ts** — writes/removes `~/.clastos/backend.port` (`{port, pid, startedAt}`); wired into `backendManagerStart.ts` (after ready, covers restarts) and `backendManager.ts` stop.
- **src/main/backendPortUtils.ts** — `preferredBackendPort()` reads `CLASTOS_PORT` (1–65535, else ignored with a warning); `backendManager.start()` passes it through so static-URL clients get a pinned backend, with random-port fallback.
- **backend/tests/test_mcp_server.py** — protocol + tool coverage against a real two-well project, incl. live-snapshot grounding, no-project plain-English errors, and the propose→wait→verdict loop.
- **backend/tests/test_mcp_bridge.py** — port-file resolution and health-gate units.
- **backend/tests/test_proposals.py** — propose/list/decide/apply coverage: validation, accept writes a named zone dataset with exact intervals, double-decide rejected, modify-accept path.

## IPC Channels
- get-backend-port
- dialog:openFolder
- store:get, store:set, store:delete

## Zone System (WP1–WP12)

### Backend — Zone DB Tables
- **zone_datasets** — zone dataset registry per well (id, well_id, name, kind, envelope_top/base_md)
- **zone_slots** — partitioned depth intervals (id, dataset_id, parent_slot_id, ord, top/base_md, zone_name, color)
- Tables: backend/database/tables/zones/table_zone_datasets.py, zone_slots.py, zone_journal.py

### Backend — Zone API
- POST /zones/datasets — create dataset (api/zones_dataset.py)
- GET /zones/datasets?well_id=X — list datasets for well
- GET /zones/datasets/{id} — full dataset with slots
- POST /zones/datasets/{id}/edit — apply edit ops (resize/split/merge/rename/recolor)
- POST /zones/datasets/from-tops — create from formation_tops
- POST /zones/datasets/{id}/apply-to-wells — bulk copy with copy/scale/reanchor strategies
- GET /catalog, POST /catalog/filter — project catalog (api/catalog.py)
- GET /nodes/contracts, GET /nodes/contracts/{type} — node scope hints (api/node_contracts.py)
- POST /scope/resolve — resolve ScopeQuery (api/scope.py)
- POST /workflow/plan — resolve + return full ExecutionUnit plan (api/workflow_plan.py)
- POST /agent/nl-to-scope — keyword NL → partial ScopeQuery (api/nl_scope.py)
- GET /schemas/{name}, GET /schemas/ — serve JSON Schema files (api/schemas_api.py)

### Backend — Zone Services
- backend/services/zones/: 22 files — apply_ops, apply_strategies, apply_to_wells, apply_well_writer, db_loader, errors, op_*, ops_*, sibling_group, tops_init, undo_redo, validation, zone_dataset_naming
- backend/services/catalog/: well_catalog.py, predicates.py
- backend/database/seed_pwls/seed_curve_aliases.py — PWLS alias seeding; live resolution in backend/services/measurement_resolver.py
- backend/services/dataset_validation.py — dataset validation rules
- backend/services/measurement_resolver.py — column-to-measurement resolution
- backend/services/unit_conversion.py — unit conversion utilities
- backend/api/project_items.py — project dataset CRUD
- backend/ontology/views.py — zone data for the browser well tree
- backend/services/workflow_curve_output/ — save workflow curves; overwrite saves now return replacement ids so the renderer can retarget plotted curves on rerun, including duplicate retired ids
- backend/services/workflow_curve_output/lineage.py — curve series assembly
- backend/services/workflow_curve_output/dataset.py — workflow output datasets
- backend/services/workflow_vshale/scope_rows.py — multi-well Vshale
- backend/services/workflow_vshale.py — Vshale linear service

### Backend — Workflow Engine (backend/workflow/)
- **spec.py** — `WorkflowSpec`, `NodeSpec`, `EdgeSpec`, `OutputConfigSpec`
- **errors.py** — `WorkflowSpecError`, `NodeRuntimeError`
- **defs.py** — `PortDef`, `NodeDef`
- **manifest.py** — workflow node manifest generation
- **topology.py** — DAG topological sort + cycle detection
- **validation.py** — node/edge/port validation and `scope_list -> scope` compatibility
- **runner.py** — sync workflow execution over the serialized spec
- **run_record.py** — run/node records + spec hashing
- **store.py** — in-memory run store for `GET /workflow/run/{run_id}`
- **nodes/scope.py** — resolves scope queries into `wells` + single-well `scope`
- **nodes/vshale.py** — computes Vshale `result` + `summary`

### Frontend — Well Canvas Zones Track (WP8–WP10)
- **Types**: src/renderer/features/wellCanvas/types/zoneTypes.ts (ZoneSlot, ZoneDataset, RenderableZoneSlot)
- **API**: src/renderer/features/wellCanvas/zonesApi.ts
- **Model**: trackTypes/zonesTrackModel.ts — ZonesTrack, makeZonesTrack
- **Colors**: trackTypes/zonesSlotColors.ts — resolveSlotColor, DEFAULT_PALETTE
- **Renderer**: trackTypes/zonesTrackRenderer.ts — Pixi.js colored rect + label rendering
- **Store**: zonesTrackStore.ts — useWellZoneDatasets, useLoadedZoneDataset selectors
- **Track sync**: reloadZoneDataset.ts + syncZoneTrackDataset.ts keep canvas zones tracks fresh after edits
- **Hit test**: trackTypes/zonesTrackHitTest.ts — hitTestZonesTrack, pixelsToDelta, snapMd
- **Gestures**: trackTypes/zonesTrackGestures.ts — buildResizeBoundaryOp, buildSplitOp, buildMergeOp, buildRenameOp (`type` op contract)
- **Interaction hook**: trackTypes/useZonesTrackInteraction.ts

### ScopeQuery zone_mode (WP6 — BREAKING)
- `zone_mode: "full_dataset" | "zones" | "per_well_md"` (default: full_dataset)
- `zone_mode="zones"`: requires `zone_dataset_name`; optional `zone_names` subset
- `zone_mode="per_well_md"`: uses `md_top` / `md_base`
- **Removed**: `zones.name_in` formation-tops filter no longer drives zone intervals
- Each resolved interval becomes an `ExecutionUnit` with `unit_id` (SHA-256) + `plan_hash`

### Frontend — Zone Creator Panel (2026-04-10)
- **Zones dock tab**: src/renderer/features/wellCanvas/ZoneCreator/ZonesTabPanel.tsx:9
- **Dataset create dialog**: src/renderer/features/wellCanvas/ZoneCreator/ZoneDatasetCreateDialog.tsx:8
- **Slot editor**: src/renderer/features/wellCanvas/ZoneCreator/ZoneSlotList.tsx:10, ZoneSlotRow.tsx, ZoneColorPicker.tsx, useLinkedBoundaries.ts
- **Creation mode ops**: src/renderer/features/wellCanvas/ZoneCreator/useZoneCreationMode.ts:7
- **Auto-naming helper**: src/renderer/features/wellCanvas/ZoneCreator/nextZonationName.ts:9, nextZonationName.test.ts
- **Track+dataset bootstrap for right-click Create Zones**: src/renderer/views/zoneCreationMouse.ts
- **Auto-color palette shuffle**: src/renderer/features/wellCanvas/ZoneCreator/partitionSlots.ts:13
- **Zone Creator Panel files**: ZoneCreatorPanel.tsx, ZoneCreatorWellPicker.tsx, ZoneCreatorDatasetPicker.tsx, ZoneCreatorSlotInspector.tsx, zoneCreatorStore.ts

### Frontend — Zonation Dataset Canvas Flow (2026-04-10)
- **Dataset drag/drop**: src/renderer/features/canvas/hooks/dropDatasetHandler.ts:17
- **Zones track properties**: src/renderer/features/canvas-engine/ZoneCreationSection.tsx
- **Dataset properties editor**: src/renderer/features/canvas-engine/DatasetInspectorCard.tsx:10 (`unassigned` + `zonation` type switching)
- **Create-zones session wiring**: src/renderer/views/useWellCanvasSession.ts:26
- **Canvas context-menu suppression**: src/renderer/views/CanvasContextMenu.tsx:11, src/renderer/views/CanvasContextMenu.test.tsx:1
  - The custom canvas context menu now swallows nested secondary-click/context-menu events so right-clicking the zone action inside the open menu does not leak into Electron’s native menu path
- **Zone mouse isolation**: src/renderer/views/zoneCreationMouse.ts:3, src/renderer/views/useCanvasZones.tsx:161
  - Zone-creation left-clicks and boundary drags are consumed at the overlay layer so first-edge placement does not fall through to generic canvas mouse handlers
- **Zone overlay focus restore**: src/renderer/views/useCanvasZones.tsx:445, src/renderer/views/useWellCanvasSession.ts:45
  - Zone-overlay clicks now explicitly refocus the viewport before consuming the event, so the next `Esc` keypress still reaches the well canvas after creating or resizing zones
- **Stale zone-dataset self-heal**: src/renderer/views/useCanvasZones.tsx:232
  - Missing zonation datasets fetched by an already-open canvas are now caught as `404`, their dead track link is cleared locally, and the user gets a plain-English recovery message instead of an uncaught promise error
- **Escape-to-exit-prompt wiring**: src/renderer/features/canvas/hooks/useCanvasKeyboardActions.ts:22, src/renderer/features/canvas/hooks/useCanvasKeyboard.ts:38, src/renderer/views/useWellCanvasSession.ts:62, src/renderer/features/canvas/hooks/useCanvasKeyboardActions.test.ts:1
  - `Esc` now reselects the active zonation track and arms a Properties-tab exit prompt instead of depending on always-visible finalize buttons
- **Properties-tab exit prompt**: src/renderer/features/canvas-engine/ZoneCreationSection.tsx:9, src/renderer/features/canvas-engine/ZoneCreationSection.test.tsx:1
  - Zone creation now shows `Fill Gaps`, `Keep Gaps`, and `Cancel` only after the exit prompt is armed; `Cancel` hides the prompt and keeps zone creation mode active

### Backend — Empty Dataset Flow (2026-04-10)
- **Empty dataset creation defaults to `unassigned`**: backend/api/project_items.py

### Project Browser — Zone Tree (2026-04-10)
- **Zone datasets in well tree payload**: backend/ontology/views.py:115
- **Delete single zone from browser**: backend/api/zones_edit.py:48, backend/services/zones/zone_crud.py:79
- **Zone tree node UI**: backend/ontology/views.py:115
- **Browser types include dataset `source` + `zones`**: src/renderer/features/project-browser/types.ts:32
- **Zone dataset/zone browser selection syncs Zone Creator**: src/renderer/features/project-browser/hooks/useProjectBrowserInspectActions.ts:48
- **Zone delete actions in browser menu**: src/renderer/features/project-browser/components/ProjectContextMenu.tsx:91, src/renderer/features/project-browser/hooks/useProjectBrowserDeleteActions.ts:10

### Frontend — Scope Node UI (WP11)
- Decomposed `ScopeQueryEditor.tsx` (228→52 lines) into:
  - components/scopeQueryTypes.ts — ScopeQuery interface + PatchFn + INPUT_CLS / LABEL_CLS
  - components/useScopeResolvePreview.ts — debounced POST /scope/resolve hook used as a silent enhancement for Preview
- **Auto-attach**: workflow/autoAttachScope.ts — adds Scope node when compute node is dropped on empty canvas

## Test Coverage

The test inventory is **generated**. See [`docs/TESTS.md`](TESTS.md) for all
331 test files grouped by area, plus the canonical run commands. Regenerate
with `npm run docs:generate`.

Tests live beside the code they cover: `backend/tests/test_*.py` for the
backend, `src/**/*.test.ts(x)` for the renderer.

## Known Gaps
- Formation Tops Editing UI
- DLIS parser (LAS only currently)
- Import Wizard: unit conversion on import, cross-row validation
