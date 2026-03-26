Last agent: Claude Opus 4.6
Completed:

## Full Frontend Restructure (Phases 1-5 DONE)

### Phase 1: Infrastructure — lint, tests, selectors
- Fixed broken test script (`npm run test` now runs vitest)
- Created `vitest.config.ts` and `eslint.config.mjs`
- ESLint rule bans bare `useXxxStore()` calls (must use selectors)
- Converted all 50 bare store calls across 25 files to use `useShallow` selectors
- Updated AGENTS.md with mandatory Zustand selector rules
- Commit: 061b724

### Phase 2: Extract CurveNode from ProjectBrowser
- Extracted CurveNode to `features/project-browser/components/CurveNode.tsx`
- Wrapped with `React.memo` for render stability
- Wrapped callbacks with `useCallback` to stabilize prop references
- Created `features/project-browser/` directory (types.ts, index.ts)
- Added `dragStart.test.tsx` — verifies CurveNode is a stable, memoized export
- Commit: 08e64f5

### Phase 3a: Split canvasStore into Zustand slices
- canvasStore.ts went from 1,192 lines → 34 lines (thin combiner)
- 5 slices in `stores/slices/`:
  - canvasDocumentSlice.ts (514 lines) — CRUD, templates, persistence
  - canvasSelectionSlice.ts (112 lines) — active canvas/well/track/curve
  - canvasInspectorSlice.ts (66 lines) — properties panel
  - canvasTrackSlice.ts (259 lines) — track/curve operations
  - canvasViewportSlice.ts (28 lines) — crosshair, cursor
- Plus canvasStore.types.ts (159 lines) and canvasHelpers.ts (223 lines)
- Public API unchanged — `useCanvasStore` hook + all types still exported
- Commit: bf1fcb5

### Phase 3b: Extract WellCanvasView hooks
- WellCanvasView went from 2,170 → 1,714 lines
- 5 hooks extracted to `features/canvas/hooks/`:
  - useCanvasDragDrop.ts (200 lines) — drag-over/drop/handleDropCurve
  - useCanvasKeyboard.ts (275 lines) — all keyboard shortcuts
  - useTrackResize.ts (71 lines) — track column resize
  - useTrackReorder.ts (150 lines) — track drag reorder
  - useBaselineDrag.ts (109 lines) — reference baseline drag
- Commit: aef38ab

### Phase 4: Move files into feature directories
- Moved components/loading/*.tsx → features/loading/components/
- Moved stores/loadingStore.ts → features/loading/store/
- Moved canvas/dragPayload.ts → shared/types/drag.ts
- Created features/loading/index.ts and shared/types/index.ts
- Commit: cde1caa

### Phase 5: Escalate lint + pre-commit hook
- ESLint Zustand rule escalated from warn → error
- Installed simple-git-hooks + lint-staged
- Pre-commit runs: lint-staged (ESLint --max-warnings 0) + typecheck
- Commit: c31db8e

### Phase 6: Split remaining large files (DONE)
- PropertiesPanel.tsx (819 → 167 lines): extracted CurvePropertiesSection, TrackPropertiesSection, ShadingPropertiesSection, ProjectInspectorSection, propertiesFields
- SettingsView.tsx (579 → 33 lines): extracted ProjectSettingsSection, WorkspaceSettingsSection, DeveloperSettingsSection, DevCurveDefaultsPanel, DevAutoLayoutPanel, DevPwlsSyncPanel, settingsTypes
- canvasDocumentSlice.ts (514 → 97 lines): extracted canvasTemplateSlice, canvasPersistenceSlice
- Commit: 3017889

### Phase 6d: Extract WellCanvasView sub-components (DONE)
- WellCanvasView went from 1,714 → 1,578 lines
- Extracted CanvasContextMenu.tsx (139 lines) — right-click context menu with track/zoom/fill actions
- Extracted JumpDepthDialog.tsx (35 lines) — jump-to-depth form
- Commit: d71960d

### Phase 6e: Extract CrossplotEngine utils + useCurveFill (DONE)
- CrossplotEngine.ts (1,700 → 1,625 lines): extracted crossplotUtils.ts (112 lines) — color utils, geometry helpers, tick generation, theme colors
- WellCanvasView.tsx (1,578 → 1,432 lines): extracted useCurveFill.ts hook (195 lines) — fill/shading logic
- Commit: b1e81fa

### Phase 6f: Directory moves (DONE)
- Moved appStore.ts → shared/stores/appStore.ts (12+ cross-feature consumers)
- Moved projectStore.ts → shared/stores/projectStore.ts
- Moved App.tsx + shell components → features/app/components/ (MainLayout, SidePanel, StatusBar, Toolbar)
- Moved canvas/ (20 files) → features/canvas-engine/ (~30 import path updates)
- Commits: 8f0ecb8, 2326203

### Phase 6g: Split CurveTrack.ts (DONE)
- CurveTrack.ts (895 → 731 lines): extracted curveTrackUtils.ts (183 lines) — constants, text styles, formatting, geometry helpers
- Commit: a584227

### Phase 6h: Extract useCanvasData hook (DONE)
- WellCanvasView.tsx (1,432 → 1,198 lines): extracted useCanvasData.ts (282 lines) — curve data fetching, metadata caching, missing curve/well cleanup
- Commit: 34aa344

## Remaining (lower priority)

| Task | Lines saved | Notes |
|------|-------------|-------|
| Extract useCanvasEngine hook from WellCanvasView | ~80 | Pixi init/destroy/rebuild |
| Extract useCanvasViewport hook from WellCanvasView | ~60 | Zoom/scroll/depth range |
| Split CrossplotEngine.ts rendering methods | ~300 | Class methods still large at 1,625 lines |
| Split AnalyzedState.tsx | ~150 | 371 lines |
| test_crossplot.py | — | 722 lines, over 80-line cap |

## Previous work (TASK-025 series)
- 025A-G: Formation tops migration (text_curve_data table, CSV importer, etc.)

## Key architectural rules (enforced)
1. **Never call useXxxStore() without a selector** — ESLint rule enforces this
2. **Never define components inside other components** — causes unmount during drag
3. **Run before every commit:** `npm run typecheck && npm run lint && npm run test`

## Current file sizes
| File | Lines | Status |
|------|-------|--------|
| WellCanvasView.tsx | 1,198 | 7 hooks extracted, further extraction possible |
| CrossplotEngine.ts | 1,625 | Utils extracted, class methods still large |
| CurveTrack.ts | 731 | Helpers extracted to curveTrackUtils.ts |
| test_crossplot.py | 722 | Tech debt — over 80-line cap |
