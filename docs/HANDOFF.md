# ClastOS Handoff — Legacy Workflow Nodes Removed

**Last agent:** Codex
**Date:** 2026-04-18

## Completed

- Removed legacy workflow node registrations for `Well Context`, `Curve Selector`, `Vshale Linear`, `Curve Output`, and `Canvas View`
- Removed legacy plot-backed workflow nodes for `Well Canvas` and `Crossplot`
- Added workflow-store migration cleanup so persisted legacy nodes and attached edges are pruned on rehydrate
- Reduced the workflow palette to active categories only (`Source`, `Computation`)
- Updated workflow/frontend/backend tests and workflow node docs to match the active registry

## Next

- Smoke-test an existing saved workflow in the desktop app to confirm the migration removes legacy nodes cleanly
- Decide whether old workflow docs/examples should be rewritten around `Scope (Oracle)` and `Vshale`
- Clean up any remaining stale CODEMAP entries outside the workflow-node section

## Warnings

- Persisted workflows containing removed node types will silently lose those nodes during store migration
- `Curve Output` is no longer part of the backend workflow manifest; saving now flows through `vshale` output config only
- `npm run lint` currently fails on pre-existing `react-hooks/exhaustive-deps` rule resolution errors in `src/renderer/features/canvas/hooks/useCanvasEngine/engineInit.ts` and `src/renderer/features/canvas/hooks/useCanvasMountEffects.ts`
