# Canvas_1.0 — Parity Checklist

Source: live code only (no docs). Each item names the old-code reference so the
implementer can see exact behavior, plus an acceptance criterion for sign-off.

Ground rules (locked):
- Old canvas is FROZEN (bug fixes only). New code lives in a separate tree.
- Pixi.js stays. Backend APIs unchanged (`canvas_documents`, zones, curve-data,
  auto-layout, display-defaults). New plot registration beside `well_canvas`.
- Check an item only when the behavior is demonstrated working in Canvas_1.0.
- Status values: `[ ]` pending · `[~]` in progress · `[x]` done · `[n/a]` cut with reason.
- Boxes are checked only on demonstrated behavior (owner's visual sign-off),
  not on code completion — implementation status lives in
  `plans/Canvas_1.0_decisions.md` (D-11 slice 1, D-14 slice 2).

## R — Rendering

### R-1 Track types
- [ ] `curve` / `depth` / `zones` track kinds (`canvas-engine/curveModels.ts`, `trackModels.ts`)
- [ ] Multi-well grouping with per-well DepthTrack + separator gap, default 48px, `wellSeparatorWidth` override (`CanvasEngineSetup.ts`, `CanvasRenderer.ts`)
- [ ] Panels: `tracks[] + viewport + linkedToMaster`; canvas `masterViewport + panels[]` (`panelModels.ts`)
- [ ] Per-track grid config (vertical none|major|minor|custom + divisions, horizontal + interval, z-order above|below) (`trackModels.ts`)
- [ ] Header templates `classic|compact` (`curveModels.ts`, `trackModels.ts`)

### R-2 Depth track
- [ ] Geometry: width 80, header 108, minimap strip 8 (`DepthTrackConstants.ts`)
- [ ] Header rows: well name (8-char truncate/MD fallback), unit FT/M, 1:N scale, DEPTH label (`DepthTrack.ts`, `renderDepthTrack.ts`)
- [ ] Scale math: 96px/in, interval ladders ft `[1..1000]` / m `[1..1000]`, ≥120px major spacing, minor=major/5 skipped if <6px (`DepthTrackLabels.ts`)
- [ ] Integer depth labels, JetBrains Mono 11 (`DepthTrackLabels.ts`)
- [ ] Major/minor tick rendering rules (`DepthTrackLabels.ts`)
- [ ] `trackType==='depth'` alternate path inside CurveTrack (REFERENCE title, horizontal ticks) (`curveTrackRenderDepth.ts`)

### R-3 Curve-track header
- [ ] Header bg, selection border, title divider, panel label (`CurveTrack.ts`, `panelStyle.ts`)
- [ ] Template rows classic (22/28) vs compact (22/24), live value + badges (`headerTemplates.ts`)
- [ ] Per-curve row: accent rect, scale line, name/min/unit/max texts, live value at cursor (`renderCurveHeaders.ts`, `curveTrackRenderHeader.ts`, `formatScaleValue.ts`, `formatLiveValue.ts`)
- [ ] `hideCurveHeaders` meta skips rows; guide curves excluded from headers (`renderCurveHeaders.ts`, `renderShadingHeaders.ts`)

### R-4 Grid
- [ ] Vertical linear (majors .25/.5/.75, minors .1–.9) and custom N-split lines (`renderGrid.ts`, `curveTrackRenderGrid.ts`)
- [ ] Log ticks per decade, mirrored when reversed (`computeLogTicks`)
- [ ] Horizontal lines at resolved depth interval (`resolveGridInterval.ts`)
- [ ] Grid z below curves unless `gridZOrder==='above'`; selected-track outline (`renderGrid.ts`)

### R-5 Curves
- [ ] Polyline with width/color/opacity/round caps; x=valueToPixel, y=depth-mapped (`renderCurveLines.ts`, `curveTrackRenderCurve.ts`)
- [ ] Breaks on null/NaN/-9999/-999.25, out-of-viewport clipping
- [ ] Retained point maps for hit-test + fills; invisible curves keep slot (`CurveTrack.ts`)

### R-6 Fills / shading
- [ ] Modes none|left|right|reference|between incl. crossover split + depth interpolation (`renderCurveFills.ts`, `renderBoundaryFill.ts`, `renderBetweenFill.ts`, `curveTrackRenderFill*.ts`)
- [ ] Color resolution (hex/rgb/css-var, 0.15 default opacity) (`resolvePixiColor.ts`)
- [ ] Reference baseline (2px line, pos/neg split); between-curves polygons
- [ ] Shading header strips 21px solid/split, order-sorted, readable labels (`renderShadingHeaders.ts`, `readableTextColor.ts`)
- [ ] Guide curves draw baseline only, no fill

### R-7 Annotations / overlays
- [ ] Selected-depth bands in selection color @0.15 (`CanvasRenderer.ts`, default `#8B5CF6`)
- [ ] Multi-well separator line; crosshair (blue, green in zone mode) with clear rules (`canvasHandleMouseMove.ts`, `CanvasEngineEvents.ts`)
- [ ] Formation tops lines + labels by confidence color (`FormationTopsRenderer.ts`)
- [ ] Zones DOM overlay: tinted blocks, snap diamond, empty hint, creation layer (cursor line, depth chip, pending dashed line, capture strips) (`canvas/zones/*.tsx`, `zonesSlotColors.ts`, `viewUtils.ts`)

### R-8 Scales & presets
- [ ] Scale engine linear/log + reversed, log safe-min clamp (`viewportUtils/valueToPixel.ts`)
- [ ] All 7 presets with exact colors/ranges (GR 0–150, RHOB 1.95–2.95, NPHI 0.45→-0.15 rev, resistivity 0.2–2000 log, DT 140→40 rev, SP -100–50, caliper 6–16) (`curvePresets*.ts`)
- [ ] Mnemonic→preset map incl. all aliases (`getRecommendedCurvePresetId.ts`)
- [ ] Preset buttons UI with recommended highlight (`CurvePresetButtons.tsx`)

### R-9 Viewport / minimap / shell states
- [ ] Primary/panel viewport derivation + pixels-per-unit (`computePrimaryViewport.ts`, `computePanelViewport.ts`)
- [ ] Pixi minimap strip + React minimap with drag + flagged dots (`DepthTrackMinimap.ts`, `Minimap.tsx`, `MinimapHelpers.ts`)
- [ ] Shell: MainLayout / Viewport (scroll, resize handles) / Overlay stack / StatusOverlay (syncing, error, depth chip) / tooltip (`views/WellCanvasMainLayout.tsx`, `CanvasViewport.tsx`, `CanvasOverlay.tsx`, `CanvasStatusOverlay.tsx`, `CurveValueTooltip.tsx`)
- [ ] Empty states: no-canvas, no-panels, drag-over variants (`CanvasEmptyState.tsx`, `WellCanvasEmptyState.tsx`)

### R-10 Layout templates
- [ ] All 7 templates (empty, auto_layout, triple_combo_gr/dn/sonic, resistivity_study, sonic_qc) with exact mnemonic sets (`layoutTemplate*.ts`)
- [ ] Template registry + types (`layoutTemplates.ts`, `layoutTemplateTypes.ts`)

## I — Interactions

### I-1 Navigation
- [ ] Wheel pan (0.2×), Ctrl/Cmd+wheel zoom at cursor (1.1/0.9, min span 1), surface centered zoom (1.2/0.85), menu zoom 0.8/1.25 + reset (`canvasHandleWheel.ts`, `useCanvasSurfaceHandlers.ts`, `useContextMenuHandlersDataset.ts`)
- [ ] Keyboard: arrows scroll/select, Home/End/0 fit, +/- zoom, G jump dialog (ignored in inputs) (`canvasViewportKeys.ts`, `useCanvasKeyboard*.ts`)
- [ ] Viewport clamp to plotted/well range; minimap drag; crosshair + cursorDepth + tooltip; click select track vs curve, empty clears (`useCanvasViewport/`, `Minimap.tsx`, `canvasHandleMouseMove.ts`, `canvasHandlePointerDown.ts`, `engineInteractionHandlers.ts`)
- [ ] Horizontal scroll factored into hit/drop math; crosshair toggle (`useCanvasSurfaceHandlers.ts`, `canvasViewportSlice.ts`)

### I-2 Drag & drop ingress
- [ ] MIME accept (curve/dataset), dropX with scroll offset, drag-over state (`useCanvasDragDrop.ts`)
- [ ] Drop-target resolution: inside vs edge-insert vs nearest fallback (`resolveDropTarget.ts`, `DropTargetResolver.ts`, `findTrackAtX.ts`)
- [ ] Curve drop: auto-create canvas, metadata fetch, display defaults, depth/zones-track divert, empty-canvas viewport init (`dropCurveHandler.ts`)
- [ ] Dataset drop: zonation-only, new zones track with envelope, viewport init (`dropDatasetHandler.ts`, `zonesApi.ts`)
- [ ] Canvas tab DnD reorder (`CanvasTabBar.tsx`)

### I-3 Track ops
- [ ] Add track / depth track at insert target incl. auto-create canvas (`useContextMenuHandlersWell.ts`, `resolveInsertTarget.ts`)
- [ ] `T` shortcut; resize drag (min 120); Ctrl-drag reorder (6px threshold); properties Move Left/Right; arrows cycle selection (`useTrackResize.ts`, `useTrackReorder*.ts`, `usePropertiesPanelTrackHandlers.ts`, `useCanvasKeyboard*.ts`)
- [ ] Delete/Backspace removes track; edit width/label/grid/header/scale; well-gap slider 16–240 (`useCanvasKeyboardActions.ts`, `Track*Section.tsx`, `WellCanvasProperties.tsx`)

### I-4 Curve ops
- [ ] Duplicate (Ctrl/Cmd+D), single + additive select, Delete removes (shading clears fill) (`useCanvasKeyboardShortcuts.ts`, `canvasHandlePointerDown.ts`, `useCanvasKeyboardActions.ts`)
- [ ] Shade left/right/reference/between + median baseline; baseline drag (±12px grab, live value update) (`useCurveFill/`, `useBaselineDrag*.ts`, `useCanvasSurfaceHandlers.ts`)
- [ ] Curve reorder (arrows/properties); preset apply; color/width/opacity/scale/visibility edit (`usePropertiesPanelCurveHandlers.ts`, `Curve*Section.tsx`)

### I-5 Zone creation & editing on canvas
- [ ] `Create Zones` menu → zones track + creation mode; overlay (cursor line, depth chip, snap diamond, pending line); two-click split; Esc prompt; engine click→split redirect (`TrackContextMenu.tsx`, `useZoneCreationMode.ts`, `ZoneCreationLayer.tsx`, `useZoneCreationPointer.ts`, `zoneCreationMouse.ts`, `canvasHandlePointerDown.ts`)
- [ ] Auto-create dataset, split/merge/rename, overlap block (`useZoneDatasetEdits.ts`, `slotUtils.ts`, `nextZonationName.ts`)
- [ ] Boundary drag outside creation (hover cursor, clamp, commit + refresh) (`ZoneCaptureLayer.tsx`, `useZoneTrackCaptureHandlers.ts`, `useZoneDragCommit.ts`, `boundaryUtils.ts`)
- [ ] ZoneCreator panels: well/dataset pickers, slot list (recolor, split, rename, color), inspector, track header switcher, gesture op builders (`wellCanvas/ZoneCreator/*`, `trackTypes/zonesTrackGestures.ts`, `useZonesTrackInteraction.ts`)

### I-6 Menus, shortcuts, toolbar, jump
- [ ] Right-click capture; 3-pane merged container; track menu (add/depth/create-zones); well menu (save/crosshair/zoom); curve menu (shade/baseline/between, gated); tab menu (save); zone menu (show/hide unnamed) (`CanvasContextMenu.tsx`, `TrackContextMenu.tsx`, `WellContextMenu.tsx`, `CurveContextMenu.tsx`, `CanvasTabContextMenu.tsx`, `ZoneSlotList.tsx`)
- [ ] Full shortcut map: Ctrl/Cmd+N/D/Tab, T, Delete, Esc, arrows, Home/End/0/+/-/G with input-focus guard (`useCanvasKeyboardShortcuts.ts`, `useCanvasKeyboardActions.ts`, `useCanvasKeyboardNavigation.ts`, `canvasViewportKeys.ts`, `useCanvasKeyboard.ts`)
- [ ] Toolbar: new canvas, tabs (select/rename/reorder/delete/save-status), template creation (`CanvasToolbar.tsx`, `CanvasTabBar.tsx`, `CanvasTab.tsx`, `useCanvasCallbacksCurve.ts`)
- [ ] Jump-to-depth dialog: G opens, prefill, validate, clamp, center, Esc cancels (`JumpDepthDialog.tsx`, `jumpDepthUtils.ts`)

## S — State, persistence, templates, properties, workspace

### S-1 Document model & store
- [ ] `CanvasDocument/panel/track/CurveOnTrack/CurveData` shapes incl. all optionals (`panelModels.ts`, `curveModels.ts`, `trackModels.ts`, `canvasStore.types/`)
- [ ] 9-slice store composition via `features/canvas/canvasStore.ts` (`stores/canvasStore.ts`)
- [ ] Factories, constants (80/180 widths, 2000ms debounce), document/track/curve/viewport/selection/inspector mutations with exact semantics (selection caps, linked selection, inspector clearing) (`canvasFactory.ts`, `canvasConstants.ts`, `canvasDocumentSlice.ts`, `canvasTrackMutationSlice.ts`, `canvasCurveOnTrackSlice.ts`, `canvasViewportSlice.ts`, `canvasPropertiesSlice.ts`, `canvasSelectionSlice/Core/Curve.ts`, `canvasInspectorSlice.ts`)
- [ ] Zones track store: per-well cache, load/invalidate, selectors (`wellCanvas/zonesTrackStore.ts`, `zonesApi.ts`)

### S-2 Persistence & repair
- [ ] Save: snapshot compare, in-flight guard, POST-vs-PUT + 404→POST fallback, silent vs dirty saves, parallel save-all, delete flow (`canvasPersistence.ts`, `canvasPersistenceSave.ts`, `canvasDocumentMutations.ts`)
- [ ] Load: normalize, active-canvas preserve, selection reset rules, blank auto-open, call coalescing (`canvasPersistenceLoad.ts`, `canvasNormalization.ts`)
- [ ] Backend: CRUD + legacy aliases + 400/404 mapping; orphan-curve pruning + zones refresh + auto-UPDATE on load (`api/canvases.py`, `services/canvas_service.py`, `canvas_sanitizer.py`)
- [ ] Drop auto-viewport + empty-track divert rules (`dropCurveHandler.ts`)

### S-3 Auto-layout, templates, presets
- [ ] Backend auto-layout grouping/ordering/unassigned + 3 endpoints (`database/auto_layout.py`, `curves_routes/`)
- [ ] Frontend builders: auto-layout canvas, template canvas, layout matcher (mnemonic→quantity→OR), track colors (`canvasAutoLayoutBuilder.ts`, `canvasTemplateBuilder.ts`, `canvasLayoutMatcher.ts`, `canvasTemplateSlice.ts`)
- [ ] Backend display defaults on drop/layout/template; drop fallback style (`dropCurveHandler.ts`, builders)

### S-4 Properties
- [ ] Context union + router mapping (canvas_document/track/curve/shading/well/dataset/db_curve/formation_top/…) (`properties/types.ts`, `PropertiesRouter.tsx`, `propertiesStore.ts`)
- [ ] Gesture→context wiring incl. null-selection fallback (`engineInteractionHandlers.ts`, project-browser inspect actions)
- [ ] All panels: WellCanvas (gap slider), Canvas (curve/track dispatch), engine PropertiesPanel switch, track sections (zone-creation/width/scale/grid/actions), curve sections (identity/display/scale/text/quality/order/fill/remove), shading sections, project inspector cards (`WellCanvasProperties.tsx`, `CanvasPropertiesPanel.tsx`, `PropertiesPanel.tsx`, `Track*Section.tsx`, `Curve*Section.tsx`, `Shading*Section.tsx`, `ProjectInspectorPanel.tsx`)
- [ ] Handlers merge incl. owning-panel lookup; silent vs dirty mark rules (`usePropertiesPanel*.ts`, `canvasPropertiesSlice.ts`)

### S-5 Workspace binding
- [ ] Plot instances (persisted, no-overwrite init, no unmount cleanup) + `usePlotInstance` (`plotInstanceStore.ts`, `usePlotInstance.ts`)
- [ ] Workspaces (persisted v6, migrate, layout CRUD, openPlot/updatePlot, FlexLayout save debounce) (`workspaceState.ts`, `workspaceStore.ts`, `workspaceActions.ts`, `DockingLayout*.tsx`)
- [ ] WellCanvas bootstrap (free-canvas reuse, DB load, binding) + session wiring + visible-instance sync (`useWellCanvasBootstrap.ts`, `useWellCanvasSession.ts`, `syncVisibleWellCanvasInstance.ts`, `electronStorage.ts`)

## G — Integrations (contract surface Canvas_1.0 must honor)

### G-1 Zones
- [ ] Catalog/single load + invalidate; ZoneCreator stores/pickers/dialogs; drag source MIME (`zonesTrackStore.ts`, `zonesApi.ts`, `ZoneCreator/*`)
- [ ] Canvas orchestrator + 404 self-heal + prop sync (`canvas/zones/useCanvasZones.tsx`, `useZoneTrackDatasetSync.ts`)
- [ ] Edits path: ops → POST edit → cache update → browser refresh; dataset ensure + track prop write (`useZoneDatasetEdits.ts`, `nextZonationName.ts`, `useZoneDragCommit.ts`)
- [ ] Shared slot color/model/gesture modules (`wellCanvas/trackTypes/*` → `canvas/zones/*`)

### G-2 Agent
- [ ] `toolUiAction` gate + dispatcher incl. all actions (`toolUiAction.ts`, `dispatchUiAction.ts`)
- [ ] `navigate_to_well` full sequence (view, appStore selection, active well, open canvas) (`dispatchUiAction.ts:36-47`)
- [ ] `sync_zone_dataset` (refresh, open, find-or-add zones track, save) (`syncZoneDatasetToCanvas.ts`, backend `zone_create_result.py`)
- [ ] `add_curve_to_canvas` → `reload_canvases` (view, reload, activate) (backend `canvas_plot.py`, `dispatchUiAction.ts:48-54`)
- [ ] Shell actions: switch_view / import wizard / agent panel / settings (`dispatchUiAction.ts:15-35`)

### G-3 Selection sync
- [ ] appStore selection shape + ZoneCreator store separation (`shared/stores/appStore.ts`)
- [ ] Crossplot→appStore→canvas direction; echo prevention; trendline-from-selection (`usePlotEngine.ts`, `usePlotInteractions.ts`, `PlotCanvas.tsx`, `useTrendlineAdder.ts`)
- [ ] Canvas inbound: bootstrap → session → engine `setSelectedDepths`; cursor→linked selection (canvasStore-local) (`useWellCanvasBootstrap.ts`, `useWellCanvasSession.ts`, `engineSelectionEffects.ts`)
- [ ] Agent writes selection on navigate (`dispatchUiAction.ts:43`); crossplot zone scoping helper (`crossplotZoneSelection.ts`)

### G-4 Ingress & properties & endpoints
- [ ] Drag MIME contract + producers (browser tree, zone picker) + OS file drop (indirect via browser refresh) (`shared/types/drag.ts`, `useProjectBrowserOpenActions.ts`, `useFileDragDrop*.ts`, `useAppInitialization.ts`, `useWellCanvasSession.ts:63`)
- [ ] Properties contexts for canvas objects (S-4); inspector metadata fetches (`ProjectInspectorPanel.tsx`)
- [ ] Backend endpoints consumed: canvases CRUD, auto-layout + depth-range, curve catalog + `curve-data?max_points=20000`, zones CRUD/edit/undo/journal, formation-tops (+ text-curve fallback), import/commit feeding via browser refresh (`canvasPersistence*.ts`, `loadCanvasMetadata.ts`, `loadCanvasCurves.ts`, `zonesApi.ts`, `engineSyncEffects.ts`, `formationTopsApi.ts`, `createCommitDatasetAction.ts`, `useCommitEffect.ts`, `useCanvasData.ts`)

### G-5 User-node outputs on canvas
- [ ] Launch: plan per outputs+wells, input tracks + invisible guide curves + output track with binding metas, canvas create/rename/viewport, workspace tab, events, save (`userNodeWellCanvas.ts`, `UserNodeWorkflowProperties.tsx:75-82`)
- [ ] Live sync: guide-drag → params → debounced rerun → persist → preview/remap application (`userNodeWellCanvas.ts:357-415,918-1026`, `useWellCanvasSession.ts:53`)
- [ ] Preview/remap event bridge: cache, `curve-remapped`, `well-loaded`, retry for fresh outputs (`canvasPreviewCurveData.ts`, `useCanvasData.ts`)
- [ ] Crossplot sibling (shared engine dir, separate plot): launch, endpoint overlay render/hit/drag, drag/commit wiring, agent endpoint action + snapshot, workflow crossplot nodes (`userNodeCrossplot.ts`, `crossplotUserNodeEndpointOverlay.ts`, `CrossplotViewport.ts`, `usePlotEngine.ts:39-51`, `crossplotUiAction.ts:128-156`, `buildUiStateSnapshot.ts:107`, `workflowCrossplot.ts`, `CrossoverScopePanel.tsx`)

## Cutover criteria
- [ ] Every box above checked with a demonstrated behavior (not code-read).
- [ ] Same canvas open in old + new shows identical tracks, scales, fills, zones.
- [ ] Full existing canvas test-suite passes against new tree (or ported equivalents).
- [ ] `well_canvas` registration points at Canvas_1.0; old kept as `well_canvas_legacy` one release.
- [ ] Old tree (`canvas/`, `canvas-engine/` well-log parts, `views/WellCanvas*`, orphaned `plots/*/`) deleted; CODEMAP updated.
