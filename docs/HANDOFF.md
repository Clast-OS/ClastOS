# ClastOS Handoff — Startup Canvas Restore

**Last agent:** Codex
**Date:** 2026-04-24

## Completed

- Kept the project-restore loading screen active until the canvas store reset and `/canvases` bootstrap load complete
- This prevents stale in-memory canvases from issuing transient `/curve-data/{id}` requests before sanitized canvas documents are loaded at startup
- Re-ran backend pytest, frontend typecheck, frontend lint, and frontend vitest successfully

## Next

- If the stale-curve startup report still appears, trace whether it comes from a persisted plot-instance binding or a dev-only Electron/HMR reload path rather than the normal project restore path
- The Electron `representedObject is not a WeakPtrToElectronMenuModelAsNSObject` lines still look like upstream Electron/macOS menu warnings, not a ClastOS data bug
- No additional follow-up is required unless startup still shows `/curve-data` 404s after this gating change

## Warnings

- The repo already had unrelated modified and untracked files before this session; this handoff only covers the startup canvas-restore slice
- Full backend pytest passed, but it still emits pre-existing warnings around FastAPI lifespan deprecations, a PWLS sync thread exception in one fixture path, and a deprecated `dict()` call in `workflow_scope_oracle.py`
