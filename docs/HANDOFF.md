# ClastOS Handoff — Scope Oracle Refresh

**Last agent:** Codex
**Date:** 2026-04-25

## Completed

- Fixed the workflow Scope Oracle refresh chain so it can recover when the renderer loses or never hydrates `activeProject.project_id`
- `/projects/wells` now returns the active `project_id`, and `projectStore.refreshProjectBrowser()` uses that payload to backfill the renderer project id before scope queries run
- `ScopeOraclePanel.tsx` now listens for the existing `clastos:well-loaded` browser-refresh event and re-fetches the oracle universe, so newly imported or reopened wells/datasets show up without reopening the node
- Added regressions for the new `/projects/wells` payload and the renderer store hydration path
- Re-ran full backend pytest, frontend typecheck, frontend lint, and full frontend vitest successfully

## Next

- If the oracle still shows `UNIVERSE_STALE`, inspect whether the active project is being cleared somewhere outside `projectStore.refreshProjectBrowser()` or whether the backend `/workflow/scope/oracle` request is failing for a different reason
- The current oracle refresh is event-driven from project-browser refreshes; if future writes bypass that refresh path, emit `clastos:well-loaded` (or introduce a narrower workflow-scope refresh event) after those mutations too

## Warnings

- The repo still contains unrelated modified and untracked files that predated this task; this handoff only covers the scope-oracle refresh slice
- Full backend pytest passed, but it still emits pre-existing warnings around FastAPI lifespan deprecations, a PWLS sync thread exception in one fixture path, and a deprecated `dict()` call in `workflow_scope_oracle.py`
