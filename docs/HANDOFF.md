# ClastOS Handoff — Petrophysics Orchestrator v1

**Last agent:** Codex
**Date:** 2026-04-21

## Completed

- Added a new `services.petrophysics_operator` package with typed Vshale operator models, well discovery, workflow-spec building, and aggregated execution summaries
- Added the new agent tool `calculate_vshale`, backed by Pydantic-generated JSON schema, audit logging, and system-prompt guidance to prefer operator tools over manual graph construction
- Updated the Vshale operator input to accept well names or UUIDs, including singular aliases like `well_name`, and to reject unknown tool parameters instead of silently defaulting to an empty target list
- Added Vshale shorthand config support so workflow nodes accept direct `gr_min` / `gr_max` overrides while preserving legacy endpoint-source config
- Added regression coverage for operator success/failure paths, agent tool schema/dispatch, and shorthand workflow execution
- Re-ran backend pytest, frontend typecheck, frontend lint, and frontend vitest successfully

## Next

- Smoke-test `calculate_vshale` through a live agent provider profile to confirm the model chooses the operator tool in normal chat flows
- Decide whether the next operator slice should be Porosity or Water Saturation, and reuse the same operator package pattern
- If batch workflow execution becomes a product goal beyond agent use, evaluate a separate `workflow.runner` enhancement rather than folding multi-well orchestration into the existing runner coercion path

## Warnings

- The repo already had unrelated modified and untracked files before this session; this handoff only covers the petrophysics-operator slice
- Full backend pytest passed, but it still emits pre-existing warnings around FastAPI lifespan deprecations, a PWLS sync thread exception in one fixture path, and a deprecated `dict()` call in `workflow_scope_oracle.py`
- If the desktop agent still behaves like the old prompt/runtime after this change, restart the backend/app so the updated system prompt and tool schema are reloaded
