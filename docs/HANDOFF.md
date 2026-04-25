# ClastOS Handoff — Scope Oracle Readiness Cache

**Last agent:** Codex
**Date:** 2026-04-25

## Completed

- Fixed the Scope Oracle properties flicker where the readiness card briefly showed `Blocked` before returning to `Ready` whenever the properties dock remounted the node
- `useScopeOracleEffects.ts` now caches the last successful oracle universe by `project_id + axis + value`, and `ScopeOraclePanel.tsx` hydrates from that cache immediately before the background refresh finishes
- The fetch path now keeps the last good universe on refresh failures instead of clearing the panel back to an empty blocked state
- Added a jsdom regression in `WorkflowProperties.test.tsx` proving the Scope Oracle stays `Ready for Vshale` while the refresh request is still pending
- Re-ran frontend typecheck, frontend lint, the targeted workflow-properties regression, and the full frontend vitest suite successfully

## Next

- If operators still notice visual churn in the Scope Oracle, consider adding an explicit subtle “Refreshing…” affordance near the stats strip rather than changing readiness state during background refreshes
- The cache is currently in-memory only; if future workflow panels need the same universe in more than one place, move it into a shared workflow-store slice instead of duplicating cache logic

## Warnings

- The repo still contains unrelated modified and untracked files that predated this task; this handoff only covers the Scope Oracle readiness-cache slice
- I did not rerun backend pytest for this pass because the change was renderer-only and the relevant frontend behavior is fully covered by lint, typecheck, and vitest
