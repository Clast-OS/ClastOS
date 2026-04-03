---
# ClastOS — Codebase Map
**Generated:** 2026-03-28
**Updated:** 2026-04-03 (clean workspace + top nav launcher)
**Status:** Current as of clean workspace + top nav launcher

## Backend API Endpoints
- GET /current-user — backend/api/auth.py:8
- GET /debug-lasio — backend/api/loading_routes.py:187
- POST /analyze — backend/api/loading_routes.py:202
- POST /commit — backend/api/loading_commit.py:248
- GET /canvases — backend/api/canvases.py:122
- POST /canvases — backend/api/canvases.py:170
- PUT /canvases/{canvas_id} — backend/api/canvases.py:204
- DELETE /canvases/{canvas_id} — backend/api/canvases.py:243
- GET /crossplot/data — backend/api/crossplot.py:29
- GET /crossplot/mineral-lines — backend/api/crossplot.py:40
- POST /crossplot/resolve-curve — backend/api/crossplot.py:49
- POST /crossplot/trendline/classical — backend/api/crossplot.py:58
- POST /crossplot/trendline/ml — backend/api/crossplot.py:69
- POST /store — backend/api/vault.py:15
- GET /verify/{file_id} — backend/api/vault.py:39
- GET /files — backend/api/vault.py:61
- GET /curves — backend/api/curves.py:186
- GET /curve-data/{curve_id} — backend/api/curves.py:256
- GET /wells/{well_id}/depth-range — backend/api/curves.py:339
- POST /curves/display-defaults — backend/api/curves.py:384
- GET /wells/{well_id}/auto-layout — backend/api/curves.py:396
- GET /admin/pwls-status — backend/api/curves.py:408
- POST /admin/pwls-sync — backend/api/curves.py:417
- POST /dev/set-active-project — backend/api/curves.py:429
- POST /create — backend/api/projects.py:21
- PATCH /settings — backend/api/projects.py:31
- GET /discover — backend/api/projects.py:44
- POST /open — backend/api/projects.py:52
- POST /close — backend/api/projects.py:79
- GET /metadata — backend/api/projects.py:86
- GET /wells — backend/api/projects.py:94
- POST /admin/cleanup-empty-curves — backend/api/project_items.py:14
- DELETE /wells/{well_id} — backend/api/project_items.py:23
- DELETE /datasets/{dataset_id} — backend/api/project_items.py:39
- DELETE /curves/{curve_id} — backend/api/project_items.py:55
- DELETE /text-curve-data/{curve_id}/{depth} — backend/api/project_text_curves.py:14
- GET /text-curve-data/{curve_id} — backend/api/project_text_curves.py:25

## Database Tables
Tables now split into `backend/database/tables/` directory:
- users — backend/database/tables/users.py
- projects, project_sessions, wells, datasets — backend/database/tables/projects.py
- aliases, pwls_properties, curve_display_defaults, null_value_registry, curve_type_ranges, curves — backend/database/tables/curves.py
- curve_data, text_curve_data, depth_gaps — backend/database/tables/curve_data.py
- deviation_surveys, deviation_survey_data — backend/database/tables/deviation_surveys.py
- formation_tops — backend/database/tables/formation_tops.py
- vault_files, audit_log — backend/database/tables/vault_audit.py
- workflows, canvas_documents, workflow_instances, workflow_executions, workflow_runs — backend/database/tables/workflows.py
- Seed data — backend/database/tables/seed_data.py, seed_functions.py
- schema.py — thin orchestrator (86 lines, was 602)

## Frontend Stores
- **useCrossplotStore** (CrossplotState): charts, activeChartId, crossplotData, crossplotLoading — features/crossplot/crossplotStore.ts
- **appStore** (AppState): currentView, backendPort, cursorDepth, selectedDepths, selectedWellId, selectionSource, selectionColor, activeThemeId, activeTheme — shared/stores/appStore.ts
- **authStore** (AuthState): isLoading, error — stores/authStore.ts
- **loadingStore** (LoadingStore): fileLoadStatus — features/loading/store/loadingStore.ts
- **projectStore** (ProjectState): currentProjectPath, isProjectOpen, isLoading — shared/stores/projectStore.ts
- **selectionStore** (SelectionState): selectedDepths, selectedWellId, selectionSource, selectionColor — shared/stores/selectionStore.ts
- **workspaceStore** (WorkspaceState): panes (single `pane-main` default), focusedDocumentType, `openDocument(doc, paneId?)`, `updateDocumentConfig(docId, config)` — paneId optional, defaults to first pane — shared/stores/workspaceStore.ts

## PlotRegistry (src/renderer/plots/)
- **types.ts** — `PlotRegistration`, `PlotDocument`, `WorkflowPort`, `PortType`, `SelectionType`, `AgentContext`
- **index.tsx** — `PLOT_REGISTRY` array, `getPlotRegistration()`, `getPlotsByGroup()`, `getWorkflowNodes()`, `getAgentTools()`
- **well_canvas/index.ts** — `WellCanvasPlot` registration (Logs group, Visualization node)
- **well_canvas/WellCanvasProperties.tsx** — Properties wrapper → `CanvasPropertiesWrapper`
- **well_canvas/WellCanvasPlotComponent.tsx** — Component wrapper → `WellCanvasView`
- **crossplot/index.ts** — `CrossplotPlot` registration (Analysis group, Visualization node)
- **crossplot/CrossplotProperties.tsx** — Properties wrapper → `CrossplotPropertiesPanel`
- **crossplot/CrossplotPlotComponent.tsx** — Component wrapper → `AnalysisView`

## Canvas Classes (features/canvas-engine/)
- **DepthTrack**: container, render — DepthTrack.ts (+ DepthTrackBackground.ts, DepthTrackConstants.ts, DepthTrackLabels.ts, DepthTrackMinimap.ts, DepthTrackRenderer.ts)
- **CrossplotEngine**: destroy, setData, resize, getHistograms, fitToData, resetFit, setTool, renderSelection, clearSelection — CrossplotEngine.ts (+ crossplotEngineInit.ts, crossplotEngineEvents.ts, crossplotEngineRenderCore.ts, crossplotEngineSelections.ts, crossplotEnginePointerEvents.ts, crossplotEngineKeyboardEvents.ts, crossplotEngineWheelEvents.ts, crossplotEngineTypes.ts)
- **CurveTrack**: container, setTrack, hitTest, render — CurveTrack.ts (+ curveTrackBuildRefSegments.ts, curveTrackGridPositions.ts, curveTrackHitTest.ts, curveTrackRenderCurve.ts, curveTrackRenderDepth.ts, curveTrackRenderFill.ts, curveTrackRenderFillBetween.ts, curveTrackRenderGrid.ts, curveTrackRenderHeader.ts, curveTrackRenderShadingHeader.ts, curveTrackTypes.ts, curveTrackUtils.ts)
- **CanvasEngine**: setCanvas, setDirty, getTrackAtX, getDropTargetAtX, destroy, getView, setRenderingEnabled, setCrosshairEnabled, setFormationTops — CanvasEngine.ts (+ CanvasEngineCore.ts, CanvasEngineEvents.ts, CanvasEngineHelpers.ts, CanvasEngineSetup.ts, CanvasEngineState.ts, CanvasInteractions.ts, CanvasRenderer.ts, canvasEngineInternals.ts, canvasEngineTypes.ts, canvasHandleMouseLeave.ts, canvasHandleMouseMove.ts, canvasHandlePointerDown.ts, canvasHandleWheel.ts)

## Canvas Hooks (features/canvas/hooks/)
- **useCanvasEngine** — initializes CanvasEngine, manages lifecycle
- **useCanvasData** — fetches curve data and depth ranges
- **useCanvasViewport** — depth range, zoom, cursor position
- **useCanvasKeyboard** — keyboard shortcuts for canvas
- **useCanvasDragDrop** — curve drag-and-drop onto tracks
- **useTrackResize** — horizontal track resizing
- **useTrackReorder** — drag-to-reorder tracks
- **useBaselineDrag** — baseline drag for fill shading
- **useCurveFill** — fill-between-curves interaction

## New Components (src/renderer/components/)
- **CanvasFolder.tsx** — Canvas folder for each well
- **DatasetNode.tsx** — Dataset tree node with drag support
- **WellNode.tsx** — Well tree node with drag/drop
- **ProjectBrowserContextMenu.tsx** — Context menu UI
- **ProjectBrowserDeleteConfirm.tsx** — Delete confirmation dialog
- **CanvasPropertiesWrapper.tsx** — Reads canvasStore, drives PropertiesPanel for well_canvas context in PropertiesDock
- **PropertiesDockContent.tsx** — Context-sensitive dock content: well_canvas → CanvasPropertiesWrapper, crossplot → CrossplotPropertiesPanel
- **DocumentPane.tsx** — Renders tabs + active document or null (silent dark space when empty)
- **DocumentTabBar.tsx** — Tab bar with document titles and close buttons
- **DocumentRenderer.tsx** — Routes document type to view component
- **DocumentPaneLaunchButtons.tsx** — ORPHANED (no imports, safe to delete)
- **features/crossplot/components/CrossplotPropertiesPanel.tsx** — Wrapper that renders PropertiesPanel in crossplot context for PropertiesDock

## Electron Main Process (src/main/)
- **main.ts** — 89 lines (was 367), thin orchestrator
- **backendManager.ts** — Backend lifecycle management
- **backendUtils.ts** — Port finding, health check, HTTP utils
- **pythonResolver.ts** — Python executable discovery

## IPC Channels
- get-backend-port
- dialog:openFolder
- store:get
- store:set
- store:delete

## Test Coverage
### Backend tests (102 passing)
- **backend/tests/test_auth.py**: test_api_current_user
- **backend/tests/test_curves_api.py**: test_get_curves_for_well, test_get_curve_data, test_get_curve_data_with_depth_range, test_get_curve_data_downsampling, test_get_well_depth_range, test_get_admin_pwls_status, test_post_admin_pwls_sync, test_dev_set_active_project_development_only
- **backend/tests/test_display_defaults.py**: test_gr_maps_to_gamma_ray_defaults, test_rhob_maps_to_bulk_density_defaults, test_rhoz_also_maps_to_bulk_density, test_nphi_is_reversed, test_rdep_is_log_scale, test_dt_is_reversed, test_resistivity_depth_sequence, test_color_avoidance, test_unknown_curve_returns_generic_defaults, test_auto_layout_groups_correctly, test_auto_layout_density_neutron_same_panel, test_auto_layout_depth_curve_excluded
- **backend/tests/test_schema.py**: test_tables_created, test_idempotency, test_audit_log_structure, test_null_value_registry_seed, test_curve_type_ranges_seed, test_curve_data_pk_constraint
- **backend/tests/test_las_parser.py**: test_parse_minimal_las, test_parse_las_20, test_parse_null_values, test_parse_unit_conversion_ft_to_m, test_parse_unit_conversion_m_to_ft, test_parse_non_standard_mnemonic, test_parse_out_of_range, test_parse_flat_line, test_parse_missing_well_section, test_parse_wrap_yes
- **backend/tests/test_canvases_api.py**: test_canvas_crud_round_trip, test_get_canvases_sanitizes_stale_curve_references
- **backend/tests/test_crossplot_data_single_well.py**: test_single_well_returns_all_points_no_limit, test_curve_resolved_by_exact_name, test_curve_resolved_by_alias, test_curve_resolved_by_pwls_property_name
- **backend/tests/test_crossplot_data_multi_well.py**: test_multi_well_points_tagged_with_well_id, test_ambiguous_returns_candidates_not_error, test_null_quality_points_excluded, test_color_curve_joined_at_matching_depths, test_mineral_lines_for_density_neutron_only, test_resolve_curve_empty_term
- **backend/tests/test_crossplot_filters.py**: test_mineral_lines_for_density_neutron_only, test_depth_range_filter, test_curve_expression_filter_single_condition, test_curve_expression_filter_compound_and, test_formation_filter_no_tops_passes_all, test_formation_filter_with_tops_filters_correctly, test_cluster_filter
- **backend/tests/test_crossplot_trendlines_classical.py**: test_linear_trendline_returns_r2_and_equation, test_polynomial_degree2, test_power_law_fit, test_pickett_only_for_rt_phi_axes
- **backend/tests/test_crossplot_trendlines_ml.py**: test_ml_trendline_random_forest_with_cv, test_ml_trendline_saves_workflow_instance, test_gaussian_process_returns_confidence_interval, test_custom_equation_safe_eval, test_trendline_applied_to_filtered_points_only
- **backend/tests/test_multi_well_trendline.py**: test_trendline_strict_multi_well_filtering
- **backend/tests/test_las_parser_basic.py**: test_parse_minimal_las, test_parse_las_20
- **backend/tests/test_las_parser_edge_cases.py**: test_parse_missing_well_section, test_parse_wrap_yes
- **backend/tests/test_project_creation.py**: test_project_creation_folders, test_project_record_inserted, test_project_lock_content
- **backend/tests/test_vault.py**: 4 tests

### Frontend tests
- **features/canvas-engine/__tests__/publicApi.test.ts**: regression guard
- **features/crossplot/__tests__/publicApi.test.ts**: regression guard
- **features/project-browser/__tests__/dragStart.test.tsx**: drag-and-drop behavior
- **shared/__tests__/events.test.ts**: typed event bus emit/on/cleanup
- **shared/__tests__/selectionStore.test.ts**: selectionStore setSelection, clearSelection, setSelectionColor
- **features/canvas-engine/viewportUtils.test.ts**: depthToPixel, pixelToDepth, valueToPixel
- **backend/api/**: __init__.py, auth.py, canvases.py, crossplot.py, crossplot_models.py, curve_models.py, curves.py, formation_tops_compat.py, loading.py, loading_commit.py, loading_routes.py, project_items.py, project_text_curves.py, projects.py, projects_models.py, vault.py
- **backend/database/**: __init__.py, audit.py, auth_service.py, color_engine.py, connection.py, connection_project.py, project_service.py, pwls_sync.py, schema.py
- **backend/loaders/**: __init__.py, las_parser.py
- **backend/petrophysics/**: __init__.py
- **backend/petrophysics/crossplot_templates/**: __init__.py, neutron_density_generic.py
- **backend/petrophysics/equations/**: __init__.py, linear.py, polynomial.py, power_law.py, exponential.py, logarithmic.py, pickett.py
- **backend/petrophysics/trendlines/**: __init__.py, classical.py, classical_custom.py, classical_exponential.py, classical_linear.py, classical_logarithmic.py, classical_pickett.py, classical_polynomial.py, classical_power_law.py, ml.py, ml_fallback.py, ml_support.py, trendline_metrics.py
- **backend/services/**: canvas_sanitizer.py, canvas_service.py, commit_csv_service.py, commit_helpers.py, commit_las_service.py, crossplot_classical.py, crossplot_data.py, crossplot_filters_eval.py, crossplot_filters_query.py, crossplot_lookup.py, crossplot_ml.py, crossplot_queries.py, crossplot_resolution.py, crossplot_service.py, crossplot_trendline_data.py, crossplot_types.py, crossplot_utils.py, crossplot_workflow.py, csv_parser.py, curve_data.py, curve_downsampling.py, curve_metadata.py, curve_normalization.py, curve_service.py, dataset_import_service.py, dataset_naming.py, formation_tops_service.py, las_parser_service.py, las_parser_service_detect.py, las_parser_service_parse.py, loading_service.py, vault_service.py
- **backend/tests/**: test_auth.py, test_canvases_api.py, test_crossplot.py, test_curves_api.py, test_display_defaults.py, test_las_parser.py, test_loading_pipeline.py, test_project_creation.py, test_schema.py, test_vault.py
- **backend/vault/**: vault.py
- **docs/**: AUDIT_CROSSPLOT.md, AUDIT_CROSSPLOT_V2.md, ProductBible.md, CODEMAP.md, HANDOFF.md
- **src/main/**: main.ts, preload.ts
- **src/renderer/**: App.tsx, index.tsx, vitest.d.ts
- **src/renderer/canvas/**: CanvasEngine.ts, CanvasTabBar.tsx, CrossplotEngine.ts, CurveTrack.ts, CurveValueTooltip.tsx, DepthTrack.ts, Minimap.tsx, PropertiesPanel.tsx, curvePresets.ts, dragPayload.ts, layoutTemplates.ts, models.ts, types.ts, viewportUtils.test.ts, viewportUtils.ts
- **src/renderer/components/**: EPSGDropdown.tsx, FormationTopsImporter.tsx, MainLayout.tsx, NewProjectPanel.tsx, ProjectBrowser.tsx, ProjectsHomeSetup.tsx, SidePanel.tsx, StatusBar.tsx, Toolbar.tsx
- **src/renderer/components/loading/**: AnalyzedState.tsx, CommittedState.tsx, ConfirmedState.tsx, IndexedState.tsx, LoadingPanel.tsx, ReceivedState.tsx
- **src/renderer/features/crossplot/**: AgentBar.tsx, BottomBar.tsx, CrossplotArea.tsx, CurveSearchResults.tsx, CurveSearchSelect.tsx, CurveSearchSelect.types.ts, RightPanel.tsx, SelectionInsight.tsx, TabBar.tsx, ThemeSwitcher.tsx, crossplotStore.ts, crossplotStore.chartSlice.ts, crossplotStore.datasetSlice.ts, crossplotStore.defaults.ts, crossplotStore.fetchSlice.ts, crossplotStore.fetchUrls.ts, crossplotStore.filterSlice.ts, crossplotStore.groupSlice.ts, crossplotStore.selectionSlice.ts, crossplotStore.trendlineSlice.ts, crossplotStore.types.ts
- **src/renderer/features/crossplot/components/**: PlotCanvas.tsx, PlotCanvasContextMenu.tsx, PlotCanvasEmptyState.tsx, PlotCanvasLegend.tsx, PlotCanvasToolbar.tsx, plotCanvas.constants.ts, useCurveSearch.ts, usePlotData.ts, usePlotDragDrop.ts, usePlotEngine.ts, usePlotInteractions.ts
- **src/renderer/features/crossplot/components/panels/**: AxesPanel.tsx, AxisRow.tsx, ColorAxisSection.tsx, DatasetPanel.tsx, DatasetRow.tsx, DisplayPanel.tsx, FilterEditor.tsx, FilterRow.tsx, FiltersPanel.tsx, HistogramToggles.tsx, PanelSection.tsx, PointAppearance.tsx, ReferenceLinesPanel.tsx, TrendlineAdder.tsx, TrendlineGroupList.tsx, TrendlineRow.tsx, TrendlinesPanel.tsx, TrendlinesPanel.types.ts, WellPicker.tsx, axisDefaults.ts, createFilter.ts, datasetColors.ts, filterLabel.ts, useDatasetPanel.ts, useTrendlineAdder.ts
- **src/renderer/features/crossplot/filters/**: cluster.ts, curveExpression.ts, depthRange.ts, formation.ts, index.ts, well.ts
- **src/renderer/features/crossplot/templates/**: index.ts, neutronDensityGeneric.ts
- **src/renderer/features/crossplot/themes/**: dark.ts, deuteranopia.ts, north_sea.ts
- **src/renderer/features/crossplot/trendlines/**: exponential.ts, gaussianProcess.ts, gradientBoosting.ts, index.ts, linear.ts, logarithmic.ts, polynomial2.ts, powerLaw.ts, randomForest.ts
- **src/renderer/features/crossplot/types/**: chart.ts, data.ts, filter.ts, index.ts, theme.ts, trendline.ts
- **src/renderer/features/workflow/**: types.ts, registry.ts
- **src/renderer/features/workflow/nodes/**: source/well_loader.ts, qc/null_scanner.ts, petrophysics/equation_node.ts, ml/trendline_ml.ts, visualization/crossplot_node.ts, output/export_node.ts
- **src/renderer/lib/**: backendClient.ts, formationTopsApi.ts, utils.ts
- **src/renderer/stores/**: appStore.ts, authStore.ts, canvasStore.ts, loadingStore.ts, projectStore.ts
- **src/renderer/types/**: crossplot.ts
- **src/renderer/shared/types/drag.ts** — Drag MIME types and payload interfaces: CURVE, WELL, DATASET, CANVAS_DRAG_MIME, CanvasDragPayload
- **src/renderer/views/**: AnalysisView.test.tsx, AnalysisView.tsx, ProjectHome.tsx, SettingsView.tsx, WelcomeScreen.tsx, WellCanvasView.tsx, WorkflowView.tsx

## Known Gaps
- **DLIS Loading**: Backend has `las_parser.py` but no `dlis_parser.py`, though `AGENTS.md` mentions it.
- **Formation Tops Editing**: Backend API and frontend client implemented in this session (formation_tops.py, formationTopsApi.ts). Still needs UI component and canvas rendering.
- **Workflow Engine Implementation**: Tables for workflow instances and runs exist, but `WorkflowView.tsx` and backend logic for heavy processing seem pending.
- **Crossplot Filters and Groups**: Data fetching exists, but user-defined point grouping/classification UI is not fully visible in file structure.
---
