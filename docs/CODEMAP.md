---
# ClastOS — Codebase Map
**Generated:** 2026-03-28
**Updated:** 2026-04-11 (workflow execution engine, scope resolution, import wizard, zone system complete)
**Status:** Current — 100% file length compliance (80-line rule, all new files)

## Backend API Endpoints
### Auth
- GET /current-user — backend/api/auth.py:8

### Canvases
- GET /canvases — backend/api/canvases.py:41
- GET /canvases/{canvas_id} — backend/api/canvases.py:51
- POST /canvases — backend/api/canvases.py:61
- PUT /canvases/{canvas_id} — backend/api/canvases.py:71
- DELETE /canvases/{canvas_id} — backend/api/canvases.py:81

### Curves
- GET /curves — backend/api/curves.py:17
- GET /curve-data/{curve_id} — backend/api/curves.py:23
- GET /wells/{well_id}/depth-range — backend/api/curves.py:33
- POST /curves/display-defaults — backend/api/curves.py:41
- GET /wells/{well_id}/auto-layout — backend/api/curves.py:47
- GET /admin/pwls-status — backend/api/curves.py:53
- POST /admin/pwls-sync — backend/api/curves.py:60
- PATCH /curves/{curve_id}/measurement — backend/api/curves.py:125
- GET /measurements — backend/api/curves.py:135
- POST /dev/set-active-project — backend/api/curves.py:196

### Projects
- POST /projects/create — backend/api/projects.py:18
- PATCH /projects/settings — backend/api/projects.py:28
- GET /projects/discover — backend/api/projects.py:40
- POST /projects/open — backend/api/projects.py:45
- POST /projects/close — backend/api/projects.py:62
- GET /projects/metadata — backend/api/projects.py:69
- GET /projects/wells — backend/api/projects.py:74

### Project Datasets
- POST /projects/wells/{well_id}/datasets — backend/api/project_datasets.py:21
- PATCH /projects/datasets/{dataset_id} — backend/api/project_datasets.py:35

### Project Items
- DELETE /projects/wells/{well_id} — backend/api/project_items.py:24
- DELETE /projects/datasets/{dataset_id} — backend/api/project_items.py:40
- DELETE /projects/curves/{curve_id} — backend/api/project_items.py:56
- POST /admin/cleanup-empty-curves — backend/api/project_items.py:15

### Project Text Curves
- GET /text-curve-data/{curve_id} — backend/api/project_text_curves.py:25
- DELETE /text-curve-data/{curve_id}/{depth} — backend/api/project_text_curves.py:11

### Crossplot
- GET /crossplot/data — backend/api/crossplot.py:30
- GET /crossplot/mineral-lines — backend/api/crossplot.py:41
- POST /crossplot/resolve-curve — backend/api/crossplot.py:50
- POST /crossplot/trendline/classical — backend/api/crossplot.py:59
- POST /crossplot/trendline/ml — backend/api/crossplot.py:70

### Loading
- POST /load/analyze — backend/api/loading_routes.py:26
- POST /load/commit — backend/api/loading_commit.py:43
- GET /load/debug-lasio — backend/api/loading_routes.py:20

### Vault
- POST /vault/store — backend/api/vault.py:17
- GET /vault/verify/{file_id} — backend/api/vault.py:30
- GET /vault/files — backend/api/vault.py:42

### Catalog (NEW)
- GET /catalog — backend/api/catalog.py:20
- POST /catalog/filter — backend/api/catalog.py:27
- GET /catalog/wells/{well_id} — backend/api/catalog.py:38
- POST /catalog/refresh — backend/api/catalog.py:48

### Inventory (NEW)
- GET /project/inventory — backend/api/inventory.py:41
- POST /project/inventory/preview — backend/api/inventory.py:85
- POST /resolve/columns — backend/api/inventory.py:149
- POST /resolve/learn — backend/api/inventory.py:180
- GET /pwls/browse — backend/api/inventory.py:203

### Node Contracts (NEW)
- GET /nodes/contracts — backend/api/node_contracts.py:11
- GET /nodes/contracts/{node_type} — backend/api/node_contracts.py:23

### Scope Resolution (NEW)
- POST /scope/resolve — backend/api/scope.py:11

### NL-to-Scope (NEW)
- POST /agent/nl-to-scope — backend/api/nl_scope.py:66

### Workflow Plan (NEW)
- POST /workflow/plan — backend/api/workflow_plan.py:20

### Workflow Compute (NEW)
- POST /workflow/compute/vshale-linear — backend/api/workflow.py:22
- POST /workflow/output/curve — backend/api/workflow.py:34

### Workflow Runner (NEW)
- GET /workflow/manifest — backend/api/workflow_runner.py:26
- POST /workflow/run — backend/api/workflow_runner.py:31
- POST /workflow/run-async — backend/api/workflow_runner.py:43
- GET /workflow/run/{run_id} — backend/api/workflow_runner.py:61
- GET /workflow/runs — backend/api/workflow_runner.py:69
- POST /workflow/run/{run_id}/cancel — backend/api/workflow_runner.py:74
- POST /workflow/run/{run_id}/retry-failed — backend/api/workflow_runner.py:82
- GET /workflow/run/{run_id}/stream — backend/api/workflow_runner.py:122

### Agent (NEW)
- GET /agent/tools — backend/api/agent.py:127
- GET /agent/manifest — backend/api/agent.py:132

### Schemas (NEW)
- GET /schemas/{name} — backend/api/schemas_api.py:14
- GET /schemas/ — backend/api/schemas_api.py:29

### Zones — Datasets (NEW)
- POST /zones/datasets — backend/api/zones_dataset.py:41
- GET /zones/datasets?well_id=X — backend/api/zones_dataset.py:69
- GET /zones/datasets/{dataset_id} — backend/api/zones_dataset.py:80
- PATCH /zones/datasets/{dataset_id} — backend/api/zones_dataset.py:97
- DELETE /zones/datasets/{dataset_id} — backend/api/zones_dataset.py:114

### Zones — Bulk (NEW)
- POST /zones/datasets/from-tops — backend/api/zones_bulk.py:15
- POST /zones/datasets/{dataset_id}/apply-to-wells — backend/api/zones_bulk.py:42

### Zones — Edit (NEW)
- POST /zones/datasets/{dataset_id}/edit — backend/api/zones_edit.py:25
- POST /zones/datasets/{dataset_id}/undo — backend/api/zones_edit.py:37
- DELETE /zones/datasets/{dataset_id}/slots/{slot_id} — backend/api/zones_edit.py:47
- GET /zones/datasets/{dataset_id}/journal — backend/api/zones_edit.py:56

### Import Wizard (NEW)
- POST /import/fingerprint — backend/api/import_commit.py:342
- POST /import/parse-xlsx — backend/api/import_commit.py:385
- POST /import/validate — backend/api/import_commit.py:426
- POST /import/commit — backend/api/import_commit.py:458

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
- zone_datasets, zone_slots, zone_edit_journal — backend/database/tables/zones/ (3 files)
- Seed data — backend/database/tables/seed_*.py (7 files)
- Catalog tables — backend/database/tables/tables_catalog.py
- Import wizard tables — backend/database/tables/tables_import_wizard.py
- Session tables — backend/database/tables/tables_sessions.py
- Workflow runner tables — backend/database/tables/wf_runner.py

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
- **workflowRunStore** (NEW) — stores/workflowRunStore.ts
  - Runtime state for workflow execution: run records, node status, SSE streaming
- **workspaceStore** — stores/workspaceStore.ts
- **zoneCreatorStore** (NEW) — features/wellCanvas/ZoneCreator/zoneCreatorStore.ts
  - Zone creator panel state: selected well, dataset, slot editing
- **importWizardStore** (NEW) — features/import-wizard/store/importWizardStore.ts
  - Import wizard state: file parsing, column mapping, validation results

## Workflow Foundation (src/renderer/workflow/)
### Core Types & Runtime
- **types.ts** — core workflow contracts (execution modes, node status, edges, output config, canvas templates/state, workflow graph, configurable node metadata)
- **runtimeTypes.ts** — runtime value types, execution context, node output contracts
- **runtimeError.ts** — workflow execution error types and error boundary handling
- **runtimeValueCasts.ts** — runtime value casting and type coercion utilities
- **runWorkflowNode.ts** — single-node execution dispatcher
- **workflowRunnerClient.ts** — HTTP client for workflow runner backend (sync/async/SSE)
- **workflowSpecAdapter.ts** — adapts React Flow graph to WorkflowSpec for execution
- **workflowCurveCache.ts** — caches available curves for workflow node config
- **curveAliasTokens** — alias token parsing for workflow curve resolution
- **scopeText.ts** — text serialization of scope queries for display
- **resolveIntervalRange.ts** — resolves MD interval ranges from scope units
- **resolveScopeWells.ts** — resolves well selectors to concrete well lists
- **resolveScopedCurveDecision.ts** — decides curve binding strategy for scoped wells
- **selectScopeDatasets.ts** — dataset selection helper for scope nodes
- **getScopeConsumerConfig.ts** — extracts consumer config from scope node output
- **openWellCanvasTab.ts** — opens workflow result tabs on well canvas
- **canvasResultView.ts** — manages canvas view state for workflow results
- **buildScopePreview.ts** — builds scope preview data for UI display
- **buildScopePreview.test.ts** — scope preview build tests
- **formatWorkflowConnection.ts** — formats connection labels for workflow edges
- **formatWorkflowConnection.test.ts** — connection formatting tests
- **autoAttachScope.ts** — auto-attaches scope node when compute node dropped on empty canvas

### Connection & Validation
- **connectionValidator.ts** — typed edge compatibility validation (`validateConnection`: src/renderer/workflow/connectionValidator.ts:17)
- **connectionValidator.test.ts** — connection validation tests

### Node Registry
- **nodes/index.ts** — unified workflow node registry (`getNodeByType`, `getNodesByCategory`, `getDefaultNodeConfig`: src/renderer/workflow/nodes/index.ts:46)
- **nodes/index.test.ts** — node registry unit tests
- **nodes/types.ts** — node type definitions
- **nodes/well_source.ts** — `Well Context` selection node with explicit well-source mode
- **nodes/curve_selector.ts** — explicit curve-selection node for workflow chains
- **nodes/vshale_linear.ts** — Vshale computation node (classical)
- **nodes/vshale.ts** — Vshale computation node (alias-based)
- **nodes/vsh_compute.ts** — Vshale compute node (service-backed)
- **nodes/curve_output.ts** — output node for saving workflow curves to project datasets
- **nodes/canvas_view.ts** — visualization node for opening workflow results on a canvas
- **nodes/scope.ts** — scope query node with zone_mode support
- **nodes/scope_well.ts** — scope well selector node
- **nodes/review.ts** — review/approval node
- **nodes/review_save.ts** — review save helper

### Workflow UI Components
- **components/WorkflowToolbar.tsx** — top execution-mode toolbar
- **components/WorkflowNodePalette.tsx** — left palette of draggable categorized workflow nodes
- **components/WorkflowNodeCard.tsx** — custom React Flow node renderer
- **components/WorkflowNodePortPairRow.tsx** — paired input/output row renderer
- **components/WorkflowRunStatusPanel.tsx** — execution status panel with SSE streaming
- **components/ScopeQueryEditor.tsx** — decomposed scope query editor
- **components/ScopeWellsSection.tsx** — well selector section (operator, basin, name_like, name_in)
- **components/ScopeDatasetSection.tsx** — dataset selector section
- **components/ScopeZoneModeSection.tsx** — zone_mode segmented control + dataset + zone names + MD range
- **components/ScopeCurvesSection.tsx** — curve selector section (mnemonics, measurement_in, require_all)
- **components/ScopeLivePreview.tsx** — live scope resolution preview (matched wells + execution units + warnings)
- **components/scopeQueryTypes.ts** — ScopeQuery interface + PatchFn + INPUT_CLS/LABEL_CLS
- **components/useScopeResolvePreview.ts** — debounced POST /scope/resolve hook

### Properties & Config
- **resolveAutoBindings.ts** — project-browser curve matching helper for node input auto-binding

## Workflow Plot Integration
- **Workflow plot registration** — src/renderer/plots/workflow/index.ts:6
- **Workflow properties panel** — src/renderer/plots/workflow/WorkflowProperties.tsx:6
- **Workflow properties tabs** — src/renderer/plots/workflow/WorkflowPropertiesTabs.tsx
- **Workflow node properties** — src/renderer/plots/workflow/WorkflowNodeProperties.tsx
- **Workflow node hints** — src/renderer/plots/workflow/WorkflowNodeHints.tsx
- **Workflow scope preview** — src/renderer/plots/workflow/WorkflowScopePreview.tsx
- **Workflow well multi-field** — src/renderer/plots/workflow/WorkflowWellMultiField.tsx
- **Workflow node config field** — src/renderer/plots/workflow/WorkflowNodeConfigField.tsx:8
- **Workflow binding section** — src/renderer/plots/workflow/WorkflowBindingSection.tsx:8
- **Workflow output config section** — src/renderer/plots/workflow/WorkflowOutputConfigSection.tsx:8
- **Workflow graph view** — src/renderer/views/WorkflowView.tsx:38
- **Plot registry helpers** — src/renderer/plots/index.tsx:20 (`getPlotsByGroup` excludes `workflow` from Plot menus), src/renderer/plots/index.tsx:29 (`getWorkflowNodes`)
- **Well Canvas workflow output** — src/renderer/plots/well_canvas/index.ts:26 now includes `well` output for graph connections
- **Properties router** — src/renderer/properties/PropertiesRouter.tsx:27 routes `workflow_node` context
- **Workflow delete sync** — `WorkflowView.tsx` removes deleted React Flow nodes from store in `onNodesDelete`
- **Workflow canvas sizing** — workflow nodes use persisted pixel width (`widthPx`) with inheritance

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
- **useCanvasEngine/** — engineInit.ts, engineSelectionEffects.ts, engineSyncEffects.ts, index.ts, types.ts
- **useCanvasViewport/** — usePlottedDepthRange.ts, usePrimaryWell.ts, useViewportClamp.ts
- **useCanvasSelectors/** — useCanvasSelectors.part1.ts, useCanvasSelectors.part2.ts
- **useCurveFill/** — fillHelpers.ts, mixHex.ts, types.ts, useCurveFillLogic.ts
- **useBaselineDrag/** — useBaselineDragStart.ts, useBaselineDragTypes.ts, useBaselineDragUpdate.ts
- **useCanvasCallbacks/** — useCanvasCallbacksCurve.ts, useCanvasCallbacksTrack.ts, useCanvasCallbacksTypes.ts
- **Dataset drop** — dropDatasetHandler.ts (creates zones tracks from Project Browser dataset drags), dropCurveHandler.ts
- **useTrackReorder/** — useTrackReorderDragStart.ts, useTrackReorderTypes.ts, useTrackReorderUpdate.ts
- **useContextMenuHandlers/** — useContextMenuHandlers.ts, useContextMenuHandlersWell.ts, useContextMenuHandlersTypes.ts
- **useCanvasKeyboard** — useCanvasKeyboardActions.ts, useCanvasKeyboardNavigation.ts, useCanvasKeyboardShortcuts.ts
- **useCanvasEffects** — useCanvasMountEffects.ts, useCanvasUpdateEffects.ts, useCanvasCleanupEffects.ts
- **loadCanvasData** / **useCanvasData** — loadCanvasCurves.ts, loadCanvasDatahelpers.ts, loadCanvasMetadata.ts
- **Canvas data errors** — canvasDataErrors.ts
- **Curve drop metadata** — fetchDropCurveMetadata.ts, fetchDropCurveMetadata.test.ts
- **Other hooks** — useBaselineDrag.ts, useCanvasDragDrop.ts, useTrackResize.ts

## Canvas Views (src/renderer/views/)
- **WellCanvasView.tsx** — Plot entry (~15 lines); composes bootstrap + session hooks
- **useWellCanvasBootstrap.ts** — plot instance, stores, assign-canvas effect (`assignFreeCanvasOrCreateEmpty`: free canvas or `createCanvas`, never reuse `canvases[0]` when all ids are taken), refs (~68 lines)
- **useWellCanvasSession.ts** — canvas data/engine/interaction hooks; now also wires zone creation mode, zones-track context menu actions, and zonation dataset drops (`src/renderer/views/useWellCanvasSession.ts:26`)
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

## Import Wizard (features/import-wizard/) (NEW)
- **types.ts** — ImportWizard types (ParsedFile, ColumnMapping, ValidationIssue, CommitResult)
- **api.ts** — HTTP client for /import/* endpoints
- **index.ts** — public exports
- **store/importWizardStore.ts** — wizard state (file, parsed data, mappings, validation)
- **components/ImportWizardPanel.tsx** — main panel shell
- **components/ColumnMappingGrid.tsx** — column-to-measurement mapping grid

## Shared Components (src/renderer/components/)
- **TopNav.tsx** — primary top navigation; Workflow opens from dedicated button (`src/renderer/components/TopNav.tsx:5`)
- **TopNavPlotMenu.tsx** — Plot dropdown menu (Workflow excluded)
- **CanvasFolder.tsx** — CanvasFolderHeader.tsx, CanvasList.tsx
- **ProjectBrowser.tsx** — well canvas list filtered by `persistedCanvasIds` (see `useProjectBrowserOpenActions.ts`); ProjectBrowserDock.tsx, ProjectFormFields.tsx
- **ProjectBrowserDock.tsx** — now hosts `Explorer | Zones | Node Palette` tabs (`src/renderer/components/ProjectBrowserDock.tsx:16`)
- **PropertiesDock.tsx** — PropertiesDockContent.tsx, CanvasPropertiesWrapper.tsx
- **DocumentPane.tsx** — DocumentTabBar.tsx, DocumentRenderer.tsx, DocumentPaneLaunchButtons.tsx
- **EPSGDropdown.tsx** — EpsgDropdownPanel.tsx, EpsgRow.tsx, EpsgSearchList.tsx, epsgDropdownLogic.ts
- **Other** — AppShell.tsx, NewProjectPanel.tsx, ProjectsHomeSetup.tsx, UnitSystemToggle.tsx
- **Hooks** — useDockResize.ts, useNewProjectForm.ts
- **App startup restore** — `useAppInitialization.ts` now restores the last open project before allowing the welcome/open-project screen (`src/renderer/hooks/useAppInitialization.ts:11`)
- **App loading gate** — `App.tsx` shows a restoring-session screen while project re-open is in progress (`src/renderer/App.tsx:11`)

## Petrophysics Equations (backend/petrophysics/equations/vshale/)
- **clavier.py** — Clavier (1971) equation
- **gr_linear.py** — Linear GR-Vshale relationship
- **larionov_old.py** — Larionov (1969) Old Rock
- **larionov_young.py** — Larionov (1969) Young Rock
- **linear.py** — Linear Vshale equation
- **steiber.py** — Steiber (1970) equation
- Each file exports: EQUATION dataclass + compute() function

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

## Zone System (WP1–WP12)

### Backend — Zone DB Tables
- **zone_datasets** — zone dataset registry per well (id, well_id, name, kind, envelope_top/base_md)
- **zone_slots** — partitioned depth intervals (id, dataset_id, parent_slot_id, ord, top/base_md, zone_name, color)
- Tables: backend/database/tables/zone_datasets.py, zone_slots.py, zone_journal.py

### Backend — Zone API
- POST /zones/datasets — create dataset (api/zones_dataset.py)
- GET /zones/datasets?well_id=X — list datasets for well
- GET /zones/datasets/{id} — full dataset with slots
- POST /zones/datasets/{id}/edit — apply edit ops (resize/split/merge/rename/recolor)
- POST /zones/datasets/from-tops — create from formation_tops
- POST /zones/datasets/{id}/apply-to-wells — bulk copy with copy/scale/reanchor strategies
- GET /catalog, POST /catalog/filter — project catalog (api/catalog.py)
- GET /nodes/contracts, GET /nodes/contracts/{type} — node scope hints (api/node_contracts.py)
- POST /scope/resolve — resolve ScopeQuery (api/scope.py)
- POST /workflow/plan — resolve + return full ExecutionUnit plan (api/workflow_plan.py)
- POST /agent/nl-to-scope — keyword NL → partial ScopeQuery (api/nl_scope.py)
- GET /schemas/{name}, GET /schemas/ — serve JSON Schema files (api/schemas_api.py)

### Backend — Zone Services
- backend/services/zones/: 22 files — apply_ops, apply_strategies, apply_to_wells, apply_well_writer, db_loader, delete_slot, errors, op_*, ops_*, sibling_group, tops_init, undo_redo, validation, zone_dataset_naming
- backend/services/catalog/: well_catalog.py, predicates.py
- backend/services/curve_aliases.py — PWLS alias resolution
- backend/services/dataset_validation.py — dataset validation rules
- backend/services/measurement_resolver.py — column-to-measurement resolution
- backend/services/unit_conversion.py — unit conversion utilities
- backend/services/project_datasets.py — project dataset CRUD
- backend/services/project_browser_zones.py — zone data for browser tree
- backend/services/workflow_curve_output.py — save workflow curves
- backend/services/workflow_curve_series.py — curve series assembly
- backend/services/workflow_output_dataset.py — workflow output datasets
- backend/services/workflow_vshale_multi.py — multi-well Vshale
- backend/services/workflow_vshale_service.py — Vshale linear service

### Backend — Workflow Engine (backend/workflow/)
- Core: spec.py, runner.py, executor.py, manifest.py, errors.py, persistence.py
- Run tracking: run_record.py, run_stamp.py, run_store.py
- Scope resolution: scope/ (9 files) — query, resolver, resolution, well_query, zone_intervals, curve_resolver, dataset_resolver, plan_hasher, result_types
- Node contracts: scope_hints.py, nodes/ (12 files) — scope, scope_builder, scope_well, vshale, vsh_compute, vshale_hints, curve_output, crossplot_node, density_porosity, review
- Schemas: backend/schemas/ — scope_query.json, execution_unit.json

### Frontend — Well Canvas Zones Track (WP8–WP10)
- **Types**: src/renderer/features/wellCanvas/types/zoneTypes.ts (ZoneSlot, ZoneDataset, RenderableZoneSlot)
- **API**: src/renderer/features/wellCanvas/zonesApi.ts
- **Model**: trackTypes/zonesTrackModel.ts — ZonesTrack, makeZonesTrack
- **Colors**: trackTypes/zonesSlotColors.ts — resolveSlotColor, DEFAULT_PALETTE
- **Renderer**: trackTypes/zonesTrackRenderer.ts — Pixi.js colored rect + label rendering
- **Store**: zonesTrackStore.ts — useWellZoneDatasets, useLoadedZoneDataset selectors
- **Track sync**: reloadZoneDataset.ts + syncZoneTrackDataset.ts keep canvas zones tracks fresh after edits
- **Hit test**: trackTypes/zonesTrackHitTest.ts — hitTestZonesTrack, pixelsToDelta, snapMd
- **Gestures**: trackTypes/zonesTrackGestures.ts — buildResizeBoundaryOp, buildSplitOp, buildMergeOp, buildRenameOp (`type` op contract)
- **Interaction hook**: trackTypes/useZonesTrackInteraction.ts

### ScopeQuery zone_mode (WP6 — BREAKING)
- `zone_mode: "full_dataset" | "zones" | "per_well_md"` (default: full_dataset)
- `zone_mode="zones"`: requires `zone_dataset_name`; optional `zone_names` subset
- `zone_mode="per_well_md"`: uses `md_top` / `md_base`
- **Removed**: `zones.name_in` formation-tops filter no longer drives zone intervals
- Each resolved interval becomes an `ExecutionUnit` with `unit_id` (SHA-256) + `plan_hash`

### Frontend — Zone Creator Panel (2026-04-10)
- **Zones dock tab**: src/renderer/features/wellCanvas/ZoneCreator/ZonesTabPanel.tsx:9
- **Dataset create dialog**: src/renderer/features/wellCanvas/ZoneCreator/ZoneDatasetCreateDialog.tsx:8
- **Slot editor**: src/renderer/features/wellCanvas/ZoneCreator/ZoneSlotList.tsx:10, ZoneSlotRow.tsx, ZoneColorPicker.tsx, useLinkedBoundaries.ts
- **Canvas envelope helper**: src/renderer/features/wellCanvas/ZoneCreator/useZoneCanvasEnvelope.ts
- **Creation mode ops**: src/renderer/features/wellCanvas/ZoneCreator/useZoneCreationMode.ts:7
- **Track+dataset bootstrap for right-click Create Zones**: src/renderer/features/wellCanvas/ZoneCreator/startZoneCreation.ts:17
- **Auto-color palette shuffle**: src/renderer/features/wellCanvas/ZoneCreator/partitionSlots.ts:13
- **Zone Creator Panel files**: ZoneCreatorPanel.tsx, ZoneCreatorWellPicker.tsx, ZoneCreatorDatasetPicker.tsx, ZoneCreatorSlotInspector.tsx, zoneCreatorStore.ts

### Frontend — Zonation Dataset Canvas Flow (2026-04-10)
- **Dataset drag/drop**: src/renderer/features/canvas/hooks/dropDatasetHandler.ts:17
- **Zones track properties**: src/renderer/features/canvas-engine/ZonesTrackPropertiesSection.tsx:7
- **Dataset properties editor**: src/renderer/features/canvas-engine/DatasetInspectorCard.tsx:10 (`unassigned` + `zonation` type switching)
- **Create-zones session wiring**: src/renderer/views/useWellCanvasSession.ts:26

### Backend — Empty Dataset Flow (2026-04-10)
- **Empty dataset creation defaults to `unassigned`**: backend/services/project_datasets.py:12

### Project Browser — Zone Tree (2026-04-10)
- **Zone datasets in well tree payload**: backend/services/project_browser_zones.py:7, backend/database/project_entities.py:26
- **Delete single zone from browser**: backend/api/zones_edit.py:48, backend/services/zones/delete_slot.py:9
- **Zone tree node UI**: src/renderer/features/project-browser/components/ZoneNode.tsx:15
- **Browser types include dataset `source` + `zones`**: src/renderer/features/project-browser/types.ts:32
- **Zone dataset/zone browser selection syncs Zone Creator**: src/renderer/features/project-browser/hooks/useProjectBrowserInspectActions.ts:48
- **Zone delete actions in browser menu**: src/renderer/features/project-browser/components/ProjectContextMenu.tsx:91, src/renderer/features/project-browser/hooks/useProjectBrowserDeleteActions.ts:10

### Frontend — Scope Node UI (WP11)
- Decomposed `ScopeQueryEditor.tsx` (228→52 lines) into:
  - components/scopeQueryTypes.ts — ScopeQuery interface + PatchFn + INPUT_CLS / LABEL_CLS
  - components/ScopeWellsSection.tsx — field/operator/basin/name_like/name_in
  - components/ScopeDatasetSection.tsx — name_in / name_like
  - components/ScopeZoneModeSection.tsx — zone_mode segmented control + dataset name + zone names + MD range
  - components/ScopeCurvesSection.tsx — mnemonics / measurement_in / require_all
  - components/useScopeResolvePreview.ts — debounced POST /scope/resolve hook
  - components/ScopeLivePreview.tsx — displays matched wells + execution units + warnings
- **Auto-attach**: workflow/autoAttachScope.ts — adds Scope node when compute node is dropped on empty canvas

## Test Coverage
### Backend tests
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
- **test_scope_resolver.py** — ScopeQuery resolution, alias service, scope node end-to-end
- **test_measurement_resolver.py** — Column-to-measurement resolution
- **test_unit_conversion_validation.py** — Unit conversion validation
- **test_workflow_runner.py** — Workflow execution (sync, async, cancel, retry)
- **test_workflow_m4.py** — M4 workflow integration tests
- **test_workflow_m5.py** — M5 workflow integration tests
- **test_workflow_fanout.py** — Fan-out execution across multiple wells
- **test_zones_*.py** — Zone CRUD, invariants, edit-ops, from-tops, apply-to-wells (zones/ subdirectory)
- **test_catalog.py** — Project catalog well summaries and predicate filter

### Frontend tests
- **features/canvas-engine/__tests__/publicApi.test.ts** — Canvas engine public API
- **features/crossplot/__tests__/publicApi.test.ts** — Crossplot public API
- **features/project-browser/__tests__/dragStart.test.tsx** — Drag-and-drop
- **shared/__tests__/events.test.ts** — Typed event bus
- **shared/__tests__/selectionStore.test.ts** — Selection store
- **stores/workflowStore.test.ts** — Workflow defaults, topological ordering, inherited node sizing
- **views/WorkflowView.test.tsx** — Workflow graph view render smoke test
- **workflow/connectionValidator.test.ts** — Typed connection validation
- **workflow/nodes/index.test.ts** — Node registry unit tests
- **workflow/buildScopePreview.test.ts** — Scope preview build tests
- **workflow/formatWorkflowConnection.test.ts** — Connection formatting tests
- **features/canvas/hooks/fetchDropCurveMetadata.test.ts** — Drop curve metadata fetch tests

## Known Gaps
- Formation Tops Editing UI
- DLIS parser (LAS only currently)
- Import Wizard: unit conversion on import, cross-row validation, file_fingerprints upsert (Layer 6.5 follow-ups)

## File Length Compliance
- **Total files:** ~900+ (after workflow engine, zones, import wizard)
- **Files >80 lines:** tracked per commit
- **Target:** 100% compliance (all files ≤80 lines)
