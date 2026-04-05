Last agent: Cursor (GPT)

Completed this session:

- **`useCanvasData` scroll / tab flicker** — Load effect no longer depends on `activeCanvas` (viewport updates were new object refs every pan/zoom). Deps: `activeCanvasId`, `requiredCurveKey`, `canvasCurveFingerprint` only; latest document passed via `activeCanvasRef` to `loadCanvasData`. **Loading banner**: `setLoading(true)` only when some required `curveId` is missing from `curveDataMapRef` (`needsNetwork`). Reduces “Syncing Well Canvas...” spam and unnecessary `curveDataVersion` / engine redraws on scroll.

- **Well Canvas persistence / browser / curve reload** (prior) — `useWellCanvasBootstrap` free-or-create; project browser `persistedCanvasIds` filter; `loadCanvasData` abort guards; curve fingerprint reload behavior.

Next:

- Continue 80-line splits / remaining work from table below.

Warnings:

- `createCanvas` still sets global `activeCanvasId` (existing behavior); creating a canvas from bootstrap may switch which canvas is “active” in the store.

---

## Prior session: Full Attack Order (File-Splitting)

### Loading UI trio
- **CommittedState.tsx** — 157 → ~65 lines using `useCommitEffect` hook
- **ConfirmedState.tsx** — 231 → ~80 lines using `useCsvColumnDetection` hook (previous session)
- **AnalyzedState.tsx** — 372 → ~50 lines using extracted sub-components (previous session)
- New hooks: `useCommitEffect.ts`, `useCsvColumnDetection.ts`
- New sub-components: `WellMetaBlock`, `CurvesTable`, `DataQualityPanel`, `LoadSummaryCard`, `CurveDrawer`

### Canvas Store Slices
- **canvasTrackSlice.ts** — 253 → 7-line re-export shim
  - `canvasTrackMutationSlice.ts` — addTrack, removeTrack, reorderTrack (~75 lines)
  - `canvasCurveOnTrackSlice.ts` — addCurveToTrack, removeCurveFromTrack, reorderCurveOnTrack, applyCurveFill (~80 lines)
  - `canvasPropertiesSlice.ts` — updateCurveProperties, updateTrackProperties, updatePanelViewport, updatePrimaryViewport (~65 lines)
- **canvasTemplateSlice.ts** — 305 → ~50-line coordinator (re-exports helpers)
  - `canvasLayoutTypes.ts` — interfaces (~45 lines)
  - `canvasLayoutMatcher.ts` — pickCurveForSelector, pickTrackColor (~45 lines)
  - `canvasAutoLayoutBuilder.ts` — buildAutoLayoutCanvas (~55 lines)
  - `canvasTemplateBuilder.ts` — buildTemplateCanvas (~75 lines)
- `canvasStore.ts` updated to spread 3 track sub-slices

### Canvas Hooks
- **useCanvasData.ts** — 293 → ~75 lines (thin hook)
  - `canvasDataTypes.ts` — interfaces (~45 lines)
  - `loadCanvasData.ts` — async loading logic (~90 lines)
- **useCanvasKeyboard.ts** — 276 → ~80 lines (compresses switch into flat ifs)
  - `canvasViewportKeys.ts` — handleViewportKey pure function (~75 lines)
- **useCanvasDragDrop.ts** — 201 → ~65 lines (thin hook)
  - `dropCurveHandler.ts` — handleDropCurve async function (~70 lines)

### ProjectBrowser type fixes
- Fixed TS errors: removed unused `wells`/`setActiveCanvas` from `useProjectBrowserActions` params
- Fixed `AppView` type mismatch in `WellNode` and `CanvasFolder`
- Fixed `openWellCanvasForWell` return type `Promise<void>` → `Promise<string>`
- Fixed canvas name missing from narrow type

### Backend: api/projects.py
- **projects.py** — 170 → ~80 lines (project lifecycle: create, open, close, discover, metadata, wells)
- **project_items.py** — new ~80-line file (CRUD: delete_well, delete_dataset, delete_curve, text-curve-data)
- Registered `project_items.router` in `main.py`
- Moved `discover_projects` from lazy import to top-level import

### LAS Loader Chain
- **las_section_parser.py** — 148 → 5-line re-export shim
  - `las_section_splitter.py` — split_sections (~35 lines)
  - `las_header_utils.py` — parse_header_line (~40 lines)
  - `las_header_parser.py` — parse_version_section, parse_well_section, parse_curve_section (~60 lines)
  - `las_ascii_parser.py` — parse_ascii_section (~22 lines)
- **las_data_processor.py** — 145 → ~35-line re-export + thin orchestrator
  - `las_db_lookups.py` — get_alias_map, get_common_nulls, get_curve_ranges (~35 lines)
  - `las_curve_processor.py` — process_single_curve, detect_depth_gaps (~75 lines)

---

## Test Results
- ✅ **77 backend tests passing**
- ✅ **TypeScript typecheck clean**

## Remaining Work

| File | Lines | Notes |
|------|-------|-------|
| CrossplotEngine.ts | ~1375 | PIXI.js canvas engine — skip until dedicated PIXI refactor sprint |
| canvasHelpers.ts | ~224 | Multiple helpers — split into logical groups |
| canvasDocumentSlice.ts | unknown | Check if over 80 |
| canvasPersistenceSlice.ts | unknown | Check if over 80 |
| canvasSelectionSlice.ts | unknown | Check if over 80 |
| canvasInspectorSlice.ts | unknown | Check if over 80 |

## Key Rules
1. **Maximum 80 lines per file** — AGENTS.md rule, no exceptions
2. **Maximum 20 lines per route** — Backend architecture
3. **One export per file** — applies to registry items (equations, templates, nodes, components, slices)
4. Run before commit: `npm run typecheck && npm run lint && npm run test`
5. Re-export shims are the correct pattern to avoid updating all import sites
