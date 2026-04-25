# ClastOS Handoff — Scope Oracle Match Narrowing

**Last agent:** Codex
**Date:** 2026-04-25

## Completed

- Fixed the Scope Oracle `Match` behavior for datasets and wells so it now honors the currently selected curve/dataset context instead of broad project-level requirement matches
- `useScopeOracleSelectors.ts` now derives visible wells and dataset names from requirement-satisfying curve instances after applying the other active filters, which means selecting `GR_1` narrows `Match` to the dataset/well combinations that actually contain `GR_1`
- Added a jsdom regression in `ScopePickers.test.tsx` covering the exact curve-driven narrowing case for datasets and wells
- Re-ran frontend typecheck, frontend lint, the targeted Scope picker regression, and the full frontend vitest suite successfully

## Next

- If users still report confusing Scope Oracle selections, review whether the badge text should also surface cross-filter context more explicitly, since the panel intentionally hides non-matching rows by default
- The readiness warnings still validate selected wells against project-level requirement matches, not the stricter cross-filtered curve/dataset combination; tighten that path too if operator feedback shows it is misleading

## Warnings

- The repo still contains unrelated modified and untracked files that predated this task; this handoff only covers the Scope Oracle match-narrowing slice
- I did not rerun backend pytest for this pass because the change was renderer-only and the earlier backend scope-oracle refresh fix was already verified separately
