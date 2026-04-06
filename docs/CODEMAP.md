---
# ClastOS — Codebase Map
**Generated:** 2026-03-28
**Updated:** 2026-04-06 (session restore + workflow category foundation)
**Status:** Current — 99% file length compliance (80-line rule)

## Backend API Endpoints
- GET /current-user — backend/api/auth.py:8
- GET /canvases — backend/api/canvases.py:44
- GET /canvases/{canvas_id} — backend/api/canvases.py:54
- POST /canvases — backend/api/canvases.py:64
- PUT /canvases/{canvas_id} — backend/api/canvases.py:74
- DELETE /canvases/{canvas_id} — backend/api/canvases.py:84
- GET /curves — backend/api/curves.py:16
- GET /curve-data/{curve_id} — backend/api/curves.py:22
- GET /wells/{well_id}/depth-range — backend/api/curves.py:32
- POST /curves/display-defaults — backend/api/curves.py:40
- GET /wells/{well_id}/auto-layout — backend/api/curves.py:46
- GET /admin/pwls-status — backend/api/curves.py:52
- POST /admin/pwls-sync — backend/api/curves.py:59
- POST /dev/set-active-project — backend/api/curves.py:67
- POST /projects/create — backend/api/projects.py:21
- PATCH /projects/settings — backend/api/projects.py:31
- GET /projects/discover — backend/api/projects.py:44
- POST /projects/open — backend/api/projects.py:52
- POST /projects/close — backend/api/projects.py:79
- GET /projects/metadata — backend/api/projects.py:86
- GET /projects/wells — backend/api/projects.py:94
- DELETE /projects/wells/{well_id} — backend/api/project_items.py:23
- DELETE /projects/datasets/{dataset_id} — backend/api/project_items.py:39
- DELETE /projects/curves/{curve_id} — backend/api/project_items.py:55
- GET /text-curve-data/{curve_id} — backend/api/project_text_curves.py:25
- DELETE /text-curve-data/{curve_id}/{depth} — backend/api/project_text_curves.py:14
- GET /crossplot/data — backend/api/crossplot.py:29
- GET /crossplot/mineral-lines — backend/api/crossplot.py:40
- POST /crossplot/resolve-curve — backend/api/crossplot.py:49
- POST /crossplot/trendline/classical — backend/api/crossplot.py:58
- POST /crossplot/trendline/ml — backend/api/crossplot.py:69
- POST /load/analyze — backend/api/loading_routes.py:202
- POST /load/commit — backend/api/loading_commit.py:248
- GET /load/debug-lasio — backend/api/loading_routes.py:187
- POST /vault/store — backend/api/vault.py:15
- GET /vault/verify/{file_id} — backend/api/vault.py:39
- GET /vault/files — backend/api/vault.py:61

## Database Tables
Tables split into `backend/database/tables/`:
- users — backend/database/tables/users.py
- projects, wells, datasets — backend/database/tables/projects.py
- aliases, pwls_properties, curve_display_defaults — backend/database/tables/curves.py
- curve_data, text_curve_data, depth_gaps — backend/database/tables/curve_data.py
- deviation_surveys, deviation_survey_data — backend/database/tables/deviation_surveys.py
- formation_tops — backend/database/tables/formation_tops.py
- vault_files, audit_log — backend/database/tables/vault_audit.py
- workflows, canvas_documents, workflow_instances, workflow_executions, workflow_runs — backend/database/tables/workflows.py
- Seed data — backend/database/tables/seed_*.py (5 files)

## Frontend Stores
- **useCrossplotStore** — features/crossplot/crossplotStore.ts
- **appStore** — shared/stores/appStore.ts
- **authStore** — stores/authStore.ts
- **loadingStore** — features/loading/store/loadingStore.ts
- **projectStore** — shared/stores/projectStore.ts
  - Restore: `restoreProjectFromPath` reopens the last project from persisted `currentProjectPath`
- **selectionStore** — shared/stores/selectionStore.ts
- **plotInstanceStore** — stores/plotInstanceStore.ts
  - Persisted document runtime state for tabs (`canvasId`, `chartId`, workflow config linkage) with hydration gate
- **useWorkflowStore** — stores/workflowStore.ts:135
  - Fields: `workflows`, `activeWorkflowId`, `workflows[].lastNodeWidthPx`, `workflows[].nodes[].widthPx`
  - Actions: `setNodeWidthPx` persists per-node size and the workflow's last-used size
- **workspaceStore** — stores/workspaceStore.ts

## Workflow Foundation (src/renderer/workflow/)
- **types.ts** — core workflow contracts (execution modes, node status, edges, output config, canvas templates/state, workflow graph, configurable node metadata)
- **connectionValidator.ts** — typed edge compatibility validation (`validateConnection`: src/renderer/workflow/connectionValidator.ts:17)
- **nodes/index.ts** — unified workflow node registry for workflow-native and plot-backed nodes (`getNodeByType`, `getNodesByCategory`, `getDefaultNodeConfig`: src/renderer/workflow/nodes/index.ts:46)
- **nodes/well_source.ts** — `Well Context` selection node with explicit well-source mode (`src/renderer/workflow/nodes/well_source.ts:4`)
- **nodes/curve_selector.ts** — explicit curve-selection node for workflow chains (`src/renderer/workflow/nodes/curve_selector.ts:4`)
- **nodes/vshale_linear.ts** — computation node with alias-based GR auto-binding hints (`src/renderer/workflow/nodes/vshale_linear.ts:4`)
- **nodes/curve_output.ts** — output node for saving workflow curves to project datasets (`src/renderer/workflow/nodes/curve_output.ts:4`)
- **nodes/canvas_view.ts** — visualization node for opening workflow results on a canvas (`src/renderer/workflow/nodes/canvas_view.ts:4`)
- **resolveAutoBindings.ts** — project-browser curve matching helper for node input auto-binding (`src/renderer/workflow/resolveAutoBindings.ts:25`)

## Workflow Plot Integration
- **Workflow plot registration** — src/renderer/plots/workflow/index.ts:6
- **Workflow properties panel** — src/renderer/plots/workflow/WorkflowProperties.tsx:6
- **Workflow graph view** — src/renderer/views/WorkflowView.tsx:38
- **Plot registry helpers** — src/renderer/plots/index.tsx:20 (`getPlotsByGroup` excludes `workflow` from Plot menus), src/renderer/plots/index.tsx:29 (`getWorkflowNodes`)
- **Well Canvas workflow output** — src/renderer/plots/well_canvas/index.ts:26 now includes `well` output for graph connections

## Workflow UI Components
- **WorkflowToolbar.tsx** — top execution-mode toolbar for the workflow canvas (`src/renderer/workflow/components/WorkflowToolbar.tsx:8`)
- **WorkflowNodePalette.tsx** — left palette of draggable categorized workflow nodes from the unified registry (`src/renderer/workflow/components/WorkflowNodePalette.tsx:10`)
- **WorkflowNodeCard.tsx** — custom React Flow node renderer with paired input/output rows, status, mode toggle, and inline width controls (`src/renderer/workflow/components/WorkflowNodeCard.tsx:26`)
- **WorkflowNodePortPairRow.tsx** — paired input/output row renderer for compact workflow nodes (`src/renderer/workflow/components/WorkflowNodePortPairRow.tsx:20`)
- **PropertiesRouter.tsx** — routes `workflow_node` context to workflow properties (`src/renderer/properties/PropertiesRouter.tsx:27`)
- **Workflow delete sync** — `WorkflowView.tsx` now removes deleted React Flow nodes from the store in `onNodesDelete` (`src/renderer/views/WorkflowView.tsx:151`)
- **Workflow canvas sizing** — workflow nodes now use persisted pixel width (`widthPx`) with inheritance (`src/renderer/stores/workflowStore.ts:225`)
- **Workflow properties editor** — schema-driven workflow node config, auto-binding section, and editable output policy (`src/renderer/plots/workflow/WorkflowProperties.tsx:11`, `src/renderer/plots/workflow/WorkflowNodeConfigField.tsx:8`, `src/renderer/plots/workflow/WorkflowBindingSection.tsx:8`, `src/renderer/plots/workflow/WorkflowOutputConfigSection.tsx:8`)

## Canvas Engine (features/canvas-engine/)
- **CrossplotEngine.ts** — Main class (85 lines)
  - crossplotEngineInit.ts, crossplotEngineEvents.ts, crossplotEnginePointerEvents.ts
  - crossplotEngineWheelEvents.ts, crossplotEngineKeyboardEvents.ts
  - crossplotEngineRenderCore.ts, crossplotEngineSelections.ts, crossplotEngineTypes.ts
  - CrossplotEngineOptions.ts, crossplotEngineInit.ts
- **CanvasEngine.ts** — Main class
  - CanvasEngineCore.ts, CanvasEngineEvents.ts, CanvasEngineHelpers.ts
  - CanvasEngineSetup.ts, CanvasEngineState.ts, canvasEngineInternals.ts
  - CanvasInteractions.ts, CanvasRenderer.ts, canvasEngineTypes.ts
  - canvasHandleMouseLeave.ts, canvasHandleMouseMove.ts
  - canvasHandlePointerDown.ts, canvasHandleWheel.ts
- **CurveTrack.ts** — Track rendering
  - curveTrackBuildRefSegments.ts, curveTrackGridPositions.ts, curveTrackHitTest.ts
  - curveTrackRenderCurve.ts, curveTrackRenderDepth.ts, curveTrackRenderFill.ts
  - curveTrackRenderFillBetween.ts, curveTrackRenderGrid.ts, curveTrackRenderHeader.ts
  - curveTrackRenderShadingHeader.ts, curveTrackTypes.ts, curveTrackUtils.ts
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
- **useCanvasEngine/** — engineInit.ts, engineSelectionEffects.ts, engineSyncEffects.ts
- **useCanvasViewport/** — usePlottedDepthRange.ts, usePrimaryWell.ts, useViewportClamp.ts
- **useCanvasSelectors/** — useCanvasSelectors.part1.ts, useCanvasSelectors.part2.ts
- **useCurveFill/** — fillHelpers.ts, mixHex.ts, types.ts, useCurveFillLogic.ts
- **useBaselineDrag/** — useBaselineDragStart.ts, useBaselineDragTypes.ts, useBaselineDragUpdate.ts
- **useCanvasCallbacks/** — useCanvasCallbacksCurve.ts, useCanvasCallbacksTrack.ts, useCanvasCallbacksTypes.ts
- **useTrackReorder/** — useTrackReorderDragStart.ts, useTrackReorderTypes.ts, useTrackReorderUpdate.ts
- **useContextMenuHandlers/** — useContextMenuHandlersDataset.ts, useContextMenuHandlersTypes.ts, useContextMenuHandlersWell.ts
- **useCanvasKeyboard** — useCanvasKeyboardActions.ts, useCanvasKeyboardNavigation.ts, useCanvasKeyboardShortcuts.ts
- **useCanvasEffects** — useCanvasMountEffects.ts, useCanvasUpdateEffects.ts, useCanvasCleanupEffects.ts
- **loadCanvasData** / **useCanvasData** — loadCanvasCurves.ts, loadCanvasDatahelpers.ts, loadCanvasMetadata.ts; useCanvasData load effect deps omit full `activeCanvas` (viewport-only ref churn); `activeCanvasRef` + `needsNetwork` for loading UI
- **Other hooks** — useBaselineDrag.ts, useCanvasDragDrop.ts, useTrackResize.ts

## Canvas Views (src/renderer/views/)
- **WellCanvasView.tsx** — Plot entry (~15 lines); composes bootstrap + session hooks
- **useWellCanvasBootstrap.ts** — plot instance, stores, assign-canvas effect (`assignFreeCanvasOrCreateEmpty`: free canvas or `createCanvas`, never reuse `canvases[0]` when all ids are taken), refs (~68 lines)
- **useWellCanvasSession.ts** — canvas data/engine/interaction hooks; viewport + overlay props (~50 lines)
- **WellCanvasEmptyState.tsx** — empty canvas drop zone (~37 lines)
- **WellCanvasMainLayout.tsx** — CanvasViewport + CanvasOverlay shell (~20 lines)
- **wellCanvasCurveMetadata.ts** — WellCanvasCurveMetadata type for drag/drop metadata
- CanvasViewport.tsx, CanvasOverlay.tsx
- WellContextMenu.tsx, TrackContextMenu.tsx, CurveContextMenu.tsx
- useWellCanvasViewState.ts, useCanvasViewSelectors.ts
- useCanvasViewLayoutSelectors.ts, useCanvasViewMiscSelectors.ts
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

## Shared Components (src/renderer/components/)
- **TopNav.tsx** — primary top navigation; Workflow opens from dedicated button (`src/renderer/components/TopNav.tsx:5`)
- **TopNavPlotMenu.tsx** — Plot dropdown menu (Workflow excluded)
- **CanvasFolder.tsx** — CanvasFolderHeader.tsx, CanvasList.tsx
- **ProjectBrowser.tsx** — well canvas list filtered by `persistedCanvasIds` (see `useProjectBrowserOpenActions.ts`); ProjectBrowserDock.tsx, ProjectFormFields.tsx
- **PropertiesDock.tsx** — PropertiesDockContent.tsx, CanvasPropertiesWrapper.tsx
- **DocumentPane.tsx** — DocumentTabBar.tsx, DocumentRenderer.tsx, DocumentPaneLaunchButtons.tsx
- **EPSGDropdown.tsx** — EpsgDropdownPanel.tsx, EpsgRow.tsx, EpsgSearchList.tsx, epsgDropdownLogic.ts
- **Other** — AppShell.tsx, NewProjectPanel.tsx, ProjectsHomeSetup.tsx, UnitSystemToggle.tsx
- **Hooks** — useDockResize.ts, useNewProjectForm.ts
- **App startup restore** — `useAppInitialization.ts` now restores the last open project before allowing the welcome/open-project screen (`src/renderer/hooks/useAppInitialization.ts:11`)
- **App loading gate** — `App.tsx` shows a restoring-session screen while project re-open is in progress (`src/renderer/App.tsx:11`)

## Electron Main Process (src/main/)
- **main.ts** — Entry point (90 lines)
- **backendManager.ts** — Backend lifecycle management
- **backendUtils.ts** — Port finding, health check, HTTP utils
- **pythonResolver.ts** — Python executable discovery
- **preload.ts** — Context bridge

## IPC Channels
- get-backend-port
- dialog:openFolder
- store:get, store:set, store:delete

## Test Coverage
### Backend tests (77 passing)
- **test_auth.py** — test_api_current_user
- **test_canvases_api_crud.py** — CRUD operations
- **test_canvases_api_sanitization.py** — Stale reference cleanup
- **test_crossplot_data_single_well.py** — Single well queries
- **test_crossplot_data_multi_well.py** — Multi-well queries
- **test_crossplot_filters.py** — Filter evaluation
- **test_crossplot_trendlines_classical.py** — Classical trendlines
- **test_crossplot_trendlines_ml.py** — ML trendlines
- **test_curves_api_admin.py** — Admin endpoints
- **test_curves_api_data.py** — Curve data queries
- **test_curves_api_dev.py** — Dev endpoints
- **test_curves_api_metadata.py** — Metadata endpoints
- **test_multi_well_trendline.py** — Multi-well trendline filtering
- **test_las_parser_basic.py** — Basic LAS parsing
- **test_las_parser_edge_cases.py** — Edge cases
- **test_project_creation.py** — Project creation
- **test_schema.py** — Schema initialization
- **test_vault.py** — Vault operations

### Frontend tests
- **features/canvas-engine/__tests__/publicApi.test.ts** — Canvas engine public API
- **features/crossplot/__tests__/publicApi.test.ts** — Crossplot public API
- **features/project-browser/__tests__/dragStart.test.tsx** — Drag-and-drop
- **shared/__tests__/events.test.ts** — Typed event bus
- **shared/__tests__/selectionStore.test.ts** — Selection store
- **stores/workflowStore.test.ts** — Workflow defaults, topological ordering, and inherited node sizing
- **views/WorkflowView.test.tsx** — Workflow graph view render smoke test
- **workflow/connectionValidator.test.ts** — Typed connection validation, including `well_canvas -> crossplot`

## Known Gaps
- Formation Tops Editing UI
- Workflow execution engine and node-specific configuration UI
- DLIS parser (LAS only currently)

## File Length Compliance
- **Total files:** ~600+ (after splits)
- **Files >80 lines:** 8 files (99% compliance)
- **Largest file:** Toolbar.tsx (156 lines)
- **Target:** 100% compliance (all files ≤80 lines)
