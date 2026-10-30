# Test Index

<!-- GENERATED FILE — do not edit by hand. Run:
     node scripts/generate-test-index.mjs -->

**418 test files, ~2023 test cases across 26 areas.**

Test counts are regex-derived and approximate; treat them as a size hint,
not a coverage claim.

## Canonical Commands

```bash
npm run test:frontend      # vitest run
npm run test:backend       # pytest tests/ -q
npm run test:backend:serial # pytest -n 0 (use when a test needs real threading)
npm run test:full          # both stacks
```

## Areas

| Area | Files | Cases |
| --- | --- | --- |
| `backend/tests` | 190 | 1189 |
| `features/workflow` | 61 | 237 |
| `features/canvas-engine` | 17 | 80 |
| `features/depth-align` | 8 | 79 |
| `features/agent` | 28 | 72 |
| `features/canvas-1.0` | 9 | 64 |
| `features/crossplot` | 20 | 41 |
| `features/user-nodes` | 13 | 36 |
| `renderer/stores` | 8 | 36 |
| `features/sonic-lab` | 4 | 28 |
| `features/canvas` | 12 | 27 |
| `renderer/views` | 9 | 27 |
| `features/project-browser` | 10 | 24 |
| `features/inventory-intent` | 2 | 17 |
| `features/histogram` | 6 | 14 |
| `renderer/components` | 6 | 11 |
| `main` | 2 | 8 |
| `renderer/shared` | 2 | 7 |
| `features/data-coverage` | 2 | 6 |
| `features/capillary-pressure` | 1 | 5 |
| `renderer/lib` | 2 | 5 |
| `features/app` | 1 | 3 |
| `renderer/hooks` | 2 | 3 |
| `renderer/plots` | 1 | 2 |
| `features/wellCanvas` | 1 | 1 |
| `renderer/properties` | 1 | 1 |

## backend/tests

- `backend/tests/anchor_review/test_pipeline_ids.py` — 2
- `backend/tests/anchor_review/test_smoke.py` — 5
- `backend/tests/test_acoustic_store.py` — 50
- `backend/tests/test_agent_add_curve_scope.py` — 3
- `backend/tests/test_agent_add_curve_to_canvas.py` — 3
- `backend/tests/test_agent_analyze_summary.py` — 3
- `backend/tests/test_agent_api_chat.py` — 5
- `backend/tests/test_agent_api_models.py` — 3
- `backend/tests/test_agent_api_profiles.py` — 4
- `backend/tests/test_agent_api.py` — 7
- `backend/tests/test_agent_calculate_vshale_schema.py` — 2
- `backend/tests/test_agent_canvas_placement.py` — 1
- `backend/tests/test_agent_commands.py` — 4
- `backend/tests/test_agent_context_api.py` — 4
- `backend/tests/test_agent_context_guard.py` — 5
- `backend/tests/test_agent_crossplot_tools.py` — 9
- `backend/tests/test_agent_errors.py` — 12
- `backend/tests/test_agent_folder_load.py` — 11
- `backend/tests/test_agent_histogram_tools.py` — 6
- `backend/tests/test_agent_ontology_tools.py` — 4
- `backend/tests/test_agent_router_follow_up.py` — 4
- `backend/tests/test_agent_tool_expansion.py` — 6
- `backend/tests/test_agent_tools.py` — 5
- `backend/tests/test_agent_zone_inputs.py` — 1
- `backend/tests/test_approval_deferred.py` — 2
- `backend/tests/test_archive_intake.py` — 11
- `backend/tests/test_auth.py` — 3
- `backend/tests/test_calculate_vshale_batch_concurrency.py` — 1
- `backend/tests/test_canvases_api_crud.py` — 1
- `backend/tests/test_canvases_api_sanitization.py` — 4
- `backend/tests/test_capillary_commit.py` — 9
- `backend/tests/test_capillary_parser.py` — 8
- `backend/tests/test_catalog_table_migrations.py` — 2
- `backend/tests/test_chat_loop.py` — 2
- `backend/tests/test_commit_log.py` — 2
- `backend/tests/test_coverage_backfill_threads.py` — 3
- `backend/tests/test_crossplot_data_multi_well.py` — 9
- `backend/tests/test_crossplot_data_single_well.py` — 4
- `backend/tests/test_crossplot_dataset_scope.py` — 2
- `backend/tests/test_crossplot_filters.py` — 8
- `backend/tests/test_crossplot_trendlines_classical.py` — 4
- `backend/tests/test_crossplot_trendlines_ml.py` — 5
- `backend/tests/test_crossplot_zone_interval.py` — 2
- `backend/tests/test_curve_data_null_migration.py` — 1
- `backend/tests/test_curve_dedupe.py` — 4
- `backend/tests/test_curve_family.py` — 11
- `backend/tests/test_curve_group_migration.py` — 2
- `backend/tests/test_curves_api_admin.py` — 2
- `backend/tests/test_curves_api_data.py` — 3
- `backend/tests/test_curves_api_dev.py` — 1
- `backend/tests/test_curves_api_metadata.py` — 2
- `backend/tests/test_dataset_naming.py` — 3
- `backend/tests/test_db_orchestrator_loop_reuse.py` — 1
- `backend/tests/test_db_orchestrator.py` — 3
- `backend/tests/test_deep_regressor.py` — 5
- `backend/tests/test_depth_align_api.py` — 8
- `backend/tests/test_depth_align_warp.py` — 17
- `backend/tests/test_depth_shift_constant.py` — 1
- `backend/tests/test_depth_shift_naming.py` — 2
- `backend/tests/test_depth_units.py` — 7
- `backend/tests/test_digital_log_inventory.py` — 19
- `backend/tests/test_display_defaults_auto_layout.py` — 3
- `backend/tests/test_display_defaults_gamma_density.py` — 4
- `backend/tests/test_display_defaults_resistivity_sonic.py` — 6
- `backend/tests/test_display_defaults_reversed_scale.py` — 6
- `backend/tests/test_dlis_inventory.py` — 8
- `backend/tests/test_dlis_load.py` — 15
- `backend/tests/test_dlis_parser.py` — 15
- `backend/tests/test_embeddings.py` — 7
- `backend/tests/test_histogram_api.py` — 2
- `backend/tests/test_histogram_data.py` — 9
- `backend/tests/test_http_json.py` — 4
- `backend/tests/test_import_commit_api.py` — 2
- `backend/tests/test_intake_depths_and_tokens.py` — 6
- `backend/tests/test_inventory_briefing.py` — 1
- `backend/tests/test_inventory_catalog.py` — 8
- `backend/tests/test_inventory_gaps.py` — 9
- `backend/tests/test_inventory_intent_api.py` — 9
- `backend/tests/test_inventory_intents.py` — 36
- `backend/tests/test_janitor.py` — 5
- `backend/tests/test_julia_calibration.py` — 1
- `backend/tests/test_julia_gate.py` — 19
- `backend/tests/test_julia_router_data.py` — 4
- `backend/tests/test_las_parser_basic.py` — 2
- `backend/tests/test_las_parser_edge_cases.py` — 2
- `backend/tests/test_las_parser_nulls.py` — 3
- `backend/tests/test_las_parser_units.py` — 3
- `backend/tests/test_llama_local_server.py` — 19
- `backend/tests/test_loading_pipeline_analyze.py` — 2
- `backend/tests/test_loading_pipeline_commit.py` — 2
- `backend/tests/test_local_ocr.py` — 4
- `backend/tests/test_main_startup.py` — 1
- `backend/tests/test_mcp_bridge.py` — 7
- `backend/tests/test_mcp_server.py` — 9
- `backend/tests/test_measurement_resolver_batch.py` — 3
- `backend/tests/test_measurement_resolver_identity.py` — 9
- `backend/tests/test_measurement_resolver_step1.py` — 1
- `backend/tests/test_measurement_resolver_step2.py` — 1
- `backend/tests/test_measurement_resolver_step3.py` — 2
- `backend/tests/test_measurement_resolver_step4.py` — 1
- `backend/tests/test_measurement_resolver_unresolved.py` — 1
- `backend/tests/test_measurement_resolver.py` — 8
- `backend/tests/test_model_factory.py` — 4
- `backend/tests/test_multi_well_trendline.py` — 1
- `backend/tests/test_ontology_api.py` — 2
- `backend/tests/test_ontology_service.py` — 12
- `backend/tests/test_ontology_views.py` — 4
- `backend/tests/test_openmp_guard.py` — 3
- `backend/tests/test_osdu_reference_data.py` — 2
- `backend/tests/test_petrophysics_acoustic_fixtures.py` — 11
- `backend/tests/test_petrophysics_acoustic_mstc.py` — 36
- `backend/tests/test_petrophysics_acoustic_picks.py` — 28
- `backend/tests/test_petrophysics_acoustic_stc.py` — 33
- `backend/tests/test_petrophysics_operator_failures.py` — 2
- `backend/tests/test_petrophysics_operator_success.py` — 3
- `backend/tests/test_phit_bateman_konen.py` — 7
- `backend/tests/test_predict_persist_repro.py` — 2
- `backend/tests/test_prediction_regressor_algorithms.py` — 29
- `backend/tests/test_proactive.py` — 9
- `backend/tests/test_project_creation.py` — 3
- `backend/tests/test_project_db_lock_recovery.py` — 8
- `backend/tests/test_project_entity_deletes.py` — 5
- `backend/tests/test_project_entity_file_delete.py` — 1
- `backend/tests/test_project_open_failures.py` — 4
- `backend/tests/test_project_open_legacy_schema.py` — 1
- `backend/tests/test_project_open_no_pwls_sync.py` — 3
- `backend/tests/test_project_trash.py` — 12
- `backend/tests/test_projects_api.py` — 4
- `backend/tests/test_proposals.py` — 5
- `backend/tests/test_readiness_codes_parity.py` — 1
- `backend/tests/test_reviewed_aliases.py` — 4
- `backend/tests/test_router_keywords.py` — 5
- `backend/tests/test_router_runtime.py` — 16
- `backend/tests/test_router_tools.py` — 2
- `backend/tests/test_runtime_pydantic_ai.py` — 2
- `backend/tests/test_runtime_pydantic_canvas_reads.py` — 1
- `backend/tests/test_runtime_pydantic_curve_reads.py` — 1
- `backend/tests/test_runtime_pydantic_inventory.py` — 1
- `backend/tests/test_runtime_pydantic_zone_reads.py` — 1
- `backend/tests/test_runtime_sop_execute_feedback.py` — 2
- `backend/tests/test_schema_constraints.py` — 2
- `backend/tests/test_schema_tables.py` — 4
- `backend/tests/test_scope_oracle_endpoint.py` — 5
- `backend/tests/test_scope_oracle_service.py` — 12
- `backend/tests/test_service_layer_boundaries.py` — 1
- `backend/tests/test_skills_registry.py` — 5
- `backend/tests/test_slash_guidance_chain.py` — 12
- `backend/tests/test_slash_ontology_scope.py` — 7
- `backend/tests/test_slash_paths.py` — 3
- `backend/tests/test_sliding_window.py` — 5
- `backend/tests/test_sonic_lab_api.py` — 23
- `backend/tests/test_sop_execution_summary.py` — 3
- `backend/tests/test_sop_node_policies.py` — 2
- `backend/tests/test_sop_registry_planner_helpers.py`
- `backend/tests/test_sop_registry_planner.py` — 3
- `backend/tests/test_sop_skill_steering.py` — 8
- `backend/tests/test_sop_target_wells.py` — 3
- `backend/tests/test_unit_conversion_validation.py` — 6
- `backend/tests/test_user_node_capabilities.py` — 2
- `backend/tests/test_user_node_workflow_bindings.py` — 1
- `backend/tests/test_user_nodes_contract_save.py` — 3
- `backend/tests/test_user_nodes_persist.py` — 3
- `backend/tests/test_user_nodes_registry.py` — 3
- `backend/tests/test_user_nodes_runner.py` — 9
- `backend/tests/test_user_nodes_scoped_persist_config.py` — 2
- `backend/tests/test_user_nodes_scoped_run.py` — 6
- `backend/tests/test_vault_additive.py` — 2
- `backend/tests/test_vault_project_backfill.py` — 3
- `backend/tests/test_vault_store_verify.py` — 4
- `backend/tests/test_waveform_store.py` — 15
- `backend/tests/test_workflow_acoustic.py` — 52
- `backend/tests/test_workflow_benchmark.py` — 12
- `backend/tests/test_workflow_curve_output_overwrite.py` — 2
- `backend/tests/test_workflow_library_api.py` — 3
- `backend/tests/test_workflow_ml_nodes.py` — 2
- `backend/tests/test_workflow_model_library.py` — 2
- `backend/tests/test_workflow_phit.py` — 9
- `backend/tests/test_workflow_physics_prior.py` — 4
- `backend/tests/test_workflow_qc_audit.py` — 18
- `backend/tests/test_workflow_regressor.py` — 39
- `backend/tests/test_workflow_run_store.py` — 4
- `backend/tests/test_workflow_runner.py` — 8
- `backend/tests/test_workflow_scope_multi_requirement.py` — 1
- `backend/tests/test_workflow_scope_no_requirements.py` — 4
- `backend/tests/test_workflow_scope_target_filtering.py` — 1
- `backend/tests/test_workflow_user_nodes.py` — 2
- `backend/tests/test_workflow_vshale_scope_filter.py` — 1
- `backend/tests/test_workflow_vshale_shorthand.py` — 1
- `backend/tests/test_workflow_vshale_zoned_overrides.py` — 3
- `backend/tests/test_zones_api.py` — 2

## features/workflow

- `src/renderer/features/workflow/editor/components/acousticPaletteQuickAdd.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/EntityPanel.test.tsx` — 3
- `src/renderer/features/workflow/editor/components/nodePaletteGroups.test.ts` — 2
- `src/renderer/features/workflow/editor/components/phitConfig.test.ts` — 5
- `src/renderer/features/workflow/editor/components/PhitPreviewRows.test.tsx` — 4
- `src/renderer/features/workflow/editor/components/PredictRegressorPropertiesPanel.test.tsx` — 5
- `src/renderer/features/workflow/editor/components/QcAuditPropertiesPanel.test.tsx` — 6
- `src/renderer/features/workflow/editor/components/QcCoveragePlot.test.tsx` — 4
- `src/renderer/features/workflow/editor/components/QcCoverageView.test.tsx` — 4
- `src/renderer/features/workflow/editor/components/QcSummaryTable.test.tsx` — 3
- `src/renderer/features/workflow/editor/components/ReadinessCard.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/RequirementStrip.test.tsx` — 7
- `src/renderer/features/workflow/editor/components/resolvePredictModel.test.ts` — 3
- `src/renderer/features/workflow/editor/components/resolveTrainScope.test.ts` — 7
- `src/renderer/features/workflow/editor/components/scopeAutoSeed.test.ts` — 4
- `src/renderer/features/workflow/editor/components/scopeInventoryUniverse.test.ts` — 2
- `src/renderer/features/workflow/editor/components/scopeOracleOutputs.test.ts` — 2
- `src/renderer/features/workflow/editor/components/ScopeOraclePanel.test.tsx` — 8
- `src/renderer/features/workflow/editor/components/scopeOracleRequirements.test.ts` — 4
- `src/renderer/features/workflow/editor/components/scopePhitConnect.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/ScopePickers.test.tsx` — 3
- `src/renderer/features/workflow/editor/components/scopeRequirementHints.test.ts` — 10
- `src/renderer/features/workflow/editor/components/trainFeatureRepair.test.ts` — 5
- `src/renderer/features/workflow/editor/components/userNodeEndpointConfig.test.ts` — 2
- `src/renderer/features/workflow/editor/components/UserNodeEndpointPreview.test.tsx` — 5
- `src/renderer/features/workflow/editor/components/UserNodeParamControl.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/userNodeScopeConfig.test.ts` — 2
- `src/renderer/features/workflow/editor/components/UserNodeWorkflowProperties.autorun.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/UserNodeWorkflowProperties.bulk-actions.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/UserNodeWorkflowProperties.cache.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/UserNodeWorkflowProperties.canvas-launch.test.tsx` — 3
- `src/renderer/features/workflow/editor/components/UserNodeWorkflowProperties.preview.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/UserNodeWorkflowProperties.test.tsx` — 2
- `src/renderer/features/workflow/editor/components/useScopeOracleSelectors.test.tsx` — 5
- `src/renderer/features/workflow/editor/components/useVshaleHistoryHotkeys.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/useVshaleOverrideHistory.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/vshaleConfig.test.ts` — 2
- `src/renderer/features/workflow/editor/components/VshalePreviewRows.test.tsx` — 6
- `src/renderer/features/workflow/editor/components/vshaleStats.test.ts` — 1
- `src/renderer/features/workflow/editor/components/WorkflowNodeCard.doubleClick.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/WorkflowNodePalette.test.tsx` — 1
- `src/renderer/features/workflow/editor/components/WorkflowNodePaletteDoubleClick.test.tsx` — 2
- `src/renderer/features/workflow/editor/components/WorkflowToolbar.test.tsx` — 4
- `src/renderer/features/workflow/editor/connectionValidator.test.ts` — 15
- `src/renderer/features/workflow/editor/nodes/phit.test.ts` — 2
- `src/renderer/features/workflow/editor/nodes/userNode.test.ts` — 1
- `src/renderer/features/workflow/editor/nodes/userNodeLabel.test.ts` — 1
- `src/renderer/features/workflow/editor/openSavedModelWorkflow.test.ts` — 1
- `src/renderer/features/workflow/editor/openSavedWorkflow.test.ts` — 2
- `src/renderer/features/workflow/editor/openSonicLab.test.ts` — 9
- `src/renderer/features/workflow/editor/pipelineTemplates.test.ts` — 16
- `src/renderer/features/workflow/editor/runUserNodeFromScope.test.ts` — 1
- `src/renderer/features/workflow/editor/runWorkflow.test.ts` — 7
- `src/renderer/features/workflow/editor/runWorkflowPersistRefresh.test.ts` — 1
- `src/renderer/features/workflow/editor/runWorkflowUserNode.test.ts` — 1
- `src/renderer/features/workflow/editor/workflowCrossplot.test.ts` — 22
- `src/renderer/features/workflow/editor/workflowDepthAlign.test.ts` — 8
- `src/renderer/features/workflow/editor/workflowLibrary.test.ts` — 2
- `src/renderer/features/workflow/panels/WorkflowProperties.qcThreshold.test.tsx` — 3
- `src/renderer/features/workflow/panels/WorkflowProperties.test.tsx` — 5
- `src/renderer/features/workflow/panels/WorkflowRunSummary.test.tsx` — 3

## features/canvas-engine

- `src/renderer/features/canvas-engine/__tests__/publicApi.test.ts` — 8
- `src/renderer/features/canvas-engine/calculateDistribution.test.ts` — 3
- `src/renderer/features/canvas-engine/canvasHandleWheel.test.ts` — 5
- `src/renderer/features/canvas-engine/canvasResizeObserver.test.ts` — 1
- `src/renderer/features/canvas-engine/crossplotEngineRenderCore.test.ts` — 4
- `src/renderer/features/canvas-engine/crossplotFilterUtils.test.ts` — 10
- `src/renderer/features/canvas-engine/crossplotUserNodeEndpointOverlay.test.ts` — 1
- `src/renderer/features/canvas-engine/CrossplotViewport.test.ts` — 2
- `src/renderer/features/canvas-engine/curveTrackUtils/gapThreshold.test.ts` — 6
- `src/renderer/features/canvas-engine/curveTrackUtils/resolvePixiColor.test.ts` — 3
- `src/renderer/features/canvas-engine/drawHistograms.test.ts` — 9
- `src/renderer/features/canvas-engine/drawMineralLines.test.ts` — 2
- `src/renderer/features/canvas-engine/FormationTopsRenderer.test.ts` — 2
- `src/renderer/features/canvas-engine/scaleMath.test.ts` — 10
- `src/renderer/features/canvas-engine/viewportUtils/findNearestDepth.test.ts` — 6
- `src/renderer/features/canvas-engine/wellTrackLayout.test.ts` — 6
- `src/renderer/features/canvas-engine/ZoneCreationSection.test.tsx` — 2

## features/depth-align

- `src/renderer/features/depth-align/alignGeometry.test.ts` — 24
- `src/renderer/features/depth-align/DepthAlignPlot.optimize.test.tsx` — 3
- `src/renderer/features/depth-align/DepthAlignPlot.test.tsx` — 13
- `src/renderer/features/depth-align/DepthAlignProperties.test.tsx` — 2
- `src/renderer/features/depth-align/dtw.test.ts` — 2
- `src/renderer/features/depth-align/optimizeDtw.test.ts` — 7
- `src/renderer/features/depth-align/useElementSize.test.tsx` — 4
- `src/renderer/features/depth-align/warp.test.ts` — 24

## features/agent

- `src/renderer/features/agent/agentProjectRefresh.test.ts` — 5
- `src/renderer/features/agent/api.test.ts` — 6
- `src/renderer/features/agent/approvalDisplay.test.ts` — 2
- `src/renderer/features/agent/audio/wavEncoder.test.ts` — 1
- `src/renderer/features/agent/components/AgentComposerSlash.test.tsx` — 3
- `src/renderer/features/agent/components/AgentDataDirectory.test.tsx` — 2
- `src/renderer/features/agent/components/AgentMessages.test.tsx` — 1
- `src/renderer/features/agent/components/AgentMessageText.test.ts` — 1
- `src/renderer/features/agent/components/AgentPanel.test.tsx` — 4
- `src/renderer/features/agent/components/AgentPanelApprovalReplay.test.tsx` — 1
- `src/renderer/features/agent/components/AgentPanelCheckpoint.test.tsx` — 3
- `src/renderer/features/agent/components/AgentPanelToolCalls.test.tsx` — 1
- `src/renderer/features/agent/components/ModelProvidersSection.test.tsx` — 1
- `src/renderer/features/agent/components/ProviderProfileForm.test.tsx` — 1
- `src/renderer/features/agent/components/ProviderProfileFormAutoStart.test.tsx` — 2
- `src/renderer/features/agent/components/toolEventSummary.test.ts` — 2
- `src/renderer/features/agent/components/WhisperSettingsSection.test.tsx` — 1
- `src/renderer/features/agent/context/buildAtomicUiStateSnapshot.test.ts` — 1
- `src/renderer/features/agent/context/buildUiStateSnapshot.selection.test.ts` — 1
- `src/renderer/features/agent/context/buildUiStateSnapshot.test.ts` — 4
- `src/renderer/features/agent/dispatchUiAction.test.ts` — 9
- `src/renderer/features/agent/localServerApi.test.ts` — 2
- `src/renderer/features/agent/proposals/ProposalDecisionCard.test.tsx` — 3
- `src/renderer/features/agent/proposals/useProposalStore.test.ts` — 4
- `src/renderer/features/agent/providerAuth.test.ts` — 3
- `src/renderer/features/agent/sendAgentMessage.test.ts` — 5
- `src/renderer/features/agent/syncZoneDatasetToCanvas.test.ts` — 1
- `src/renderer/features/agent/toolUiAction.test.ts` — 2

## features/canvas-1.0

- `src/renderer/features/canvas-1.0/api.test.ts` — 5
- `src/renderer/features/canvas-1.0/plotRegistration.test.ts` — 4
- `src/renderer/features/canvas-1.0/render/builder.test.ts` — 5
- `src/renderer/features/canvas-1.0/render/fillSegments.test.ts` — 13
- `src/renderer/features/canvas-1.0/render/pixiWellLayout.test.ts` — 3
- `src/renderer/features/canvas-1.0/render/presets.test.ts` — 3
- `src/renderer/features/canvas-1.0/render/scales.test.ts` — 20
- `src/renderer/features/canvas-1.0/store/loadDocumentCurveData.test.ts` — 5
- `src/renderer/features/canvas-1.0/store/viewportFit.test.ts` — 6

## features/crossplot

- `src/renderer/features/crossplot/__tests__/publicApi.test.ts` — 4
- `src/renderer/features/crossplot/buildDatasetPanelRows.context.test.ts` — 2
- `src/renderer/features/crossplot/buildDatasetPanelRows.test.ts` — 2
- `src/renderer/features/crossplot/components/panels/AxesPanel.test.tsx` — 1
- `src/renderer/features/crossplot/components/panels/axisDefaults.test.ts` — 2
- `src/renderer/features/crossplot/components/panels/DatasetPanel.test.tsx` — 1
- `src/renderer/features/crossplot/components/panels/IntervalPanel.test.tsx` — 1
- `src/renderer/features/crossplot/components/panels/PickettLinesPanel.test.tsx` — 1
- `src/renderer/features/crossplot/components/panels/ReferenceLinesPanel.test.tsx` — 1
- `src/renderer/features/crossplot/components/panels/WellPicker.test.tsx` — 1
- `src/renderer/features/crossplot/components/plotCanvasState.test.ts` — 2
- `src/renderer/features/crossplot/components/RightPanel.test.tsx` — 2
- `src/renderer/features/crossplot/components/usePlotEngine.test.ts` — 1
- `src/renderer/features/crossplot/crossplotStore.datasetSlice.test.ts` — 2
- `src/renderer/features/crossplot/crossplotStore.fetchSlice.test.ts` — 2
- `src/renderer/features/crossplot/crossplotStore.fetchUrls.test.ts` — 2
- `src/renderer/features/crossplot/datasetPalette.test.ts` — 4
- `src/renderer/features/crossplot/pickettLines.test.ts` — 6
- `src/renderer/features/crossplot/resolveCrossplotWellColor.test.ts` — 2
- `src/renderer/features/crossplot/selectedCrossplotIds.test.ts` — 2

## features/user-nodes

- `src/renderer/features/user-nodes/formatUserNodeRunResult.test.ts` — 2
- `src/renderer/features/user-nodes/UserNodeCard.test.tsx` — 1
- `src/renderer/features/user-nodes/userNodeCategories.test.ts` — 2
- `src/renderer/features/user-nodes/UserNodeContractForm.test.tsx` — 1
- `src/renderer/features/user-nodes/userNodeCrossplot.test.ts` — 2
- `src/renderer/features/user-nodes/UserNodeEditorRunPanel.test.tsx` — 1
- `src/renderer/features/user-nodes/userNodeHistogram.test.ts` — 3
- `src/renderer/features/user-nodes/UserNodeMetadataProperties.test.tsx` — 1
- `src/renderer/features/user-nodes/UserNodeParamRows.test.tsx` — 1
- `src/renderer/features/user-nodes/userNodeProjectRefresh.test.ts` — 4
- `src/renderer/features/user-nodes/UserNodePropertiesPanel.test.tsx` — 1
- `src/renderer/features/user-nodes/UserNodeRunPanel.test.tsx` — 3
- `src/renderer/features/user-nodes/userNodeWellCanvas.test.ts` — 14

## renderer/stores

- `src/renderer/stores/plotInstanceCleanup.test.ts` — 4
- `src/renderer/stores/propertiesStore.test.ts` — 2
- `src/renderer/stores/slices/canvasPersistence.test.ts` — 5
- `src/renderer/stores/slices/canvasPersistenceLoad.test.ts` — 1
- `src/renderer/stores/syncVisibleWellCanvasInstance.test.ts` — 3
- `src/renderer/stores/wellCanvasTabs.test.ts` — 4
- `src/renderer/stores/wellCanvasTabSelection.test.ts` — 6
- `src/renderer/stores/workflowStore.test.ts` — 11

## features/sonic-lab

- `src/renderer/features/sonic-lab/components/DatabaseWaveformPicker.test.tsx` — 5
- `src/renderer/features/sonic-lab/components/SonicControlPanel.test.tsx` — 10
- `src/renderer/features/sonic-lab/sonicDisplay.test.ts` — 5
- `src/renderer/features/sonic-lab/SonicLabView.test.tsx` — 8

## features/canvas

- `src/renderer/features/canvas/hooks/dropCurveHandler.test.ts` — 1
- `src/renderer/features/canvas/hooks/loadCanvasCurves.test.ts` — 2
- `src/renderer/features/canvas/hooks/loadCanvasDataHelpers.test.ts` — 2
- `src/renderer/features/canvas/hooks/loadCanvasMetadata.test.ts` — 2
- `src/renderer/features/canvas/hooks/useCanvasCallbacksCurve.test.ts` — 1
- `src/renderer/features/canvas/hooks/useCanvasData.test.tsx` — 4
- `src/renderer/features/canvas/hooks/useCanvasEngine/engineInit.test.tsx` — 1
- `src/renderer/features/canvas/hooks/useCanvasEngine/engineSyncEffects.test.tsx` — 1
- `src/renderer/features/canvas/hooks/useCanvasKeyboardActions.test.ts` — 1
- `src/renderer/features/canvas/hooks/useCanvasKeyboardShortcuts.test.ts` — 2
- `src/renderer/features/canvas/hooks/useCanvasViewport/useViewportClamp.test.tsx` — 7
- `src/renderer/features/canvas/zones/ProposalZonesOverlay.test.tsx` — 3

## renderer/views

- `src/renderer/views/AnalysisView.test.tsx` — 9
- `src/renderer/views/CanvasContextMenu.test.tsx` — 1
- `src/renderer/views/CanvasViewport.test.tsx` — 1
- `src/renderer/views/useCanvasZones.test.tsx` — 4
- `src/renderer/views/useProjectOpener.test.tsx` — 5
- `src/renderer/views/useVisibleZoneFinalizer.test.tsx` — 2
- `src/renderer/views/useWellCanvasTabSelection.test.tsx` — 3
- `src/renderer/views/WellCanvasView.test.tsx` — 1
- `src/renderer/views/WorkflowView.test.tsx` — 1

## features/project-browser

- `src/renderer/features/project-browser/__tests__/dragStart.test.tsx` — 3
- `src/renderer/features/project-browser/components/CapillaryPressureNode.test.tsx` — 4
- `src/renderer/features/project-browser/components/CoverageNode.test.tsx` — 3
- `src/renderer/features/project-browser/components/DatasetNode.test.tsx` — 4
- `src/renderer/features/project-browser/components/ProjectContextMenu.test.tsx` — 2
- `src/renderer/features/project-browser/components/SavedModelsSection.test.tsx` — 1
- `src/renderer/features/project-browser/components/SavedWorkflowSection.test.tsx` — 1
- `src/renderer/features/project-browser/components/TrashSection.test.tsx` — 3
- `src/renderer/features/project-browser/hooks/useProjectBrowserDeleteActions.test.tsx` — 2
- `src/renderer/features/project-browser/hooks/useProjectBrowserEffects.test.tsx` — 1

## features/inventory-intent

- `src/renderer/features/inventory-intent/api.test.ts` — 4
- `src/renderer/features/inventory-intent/IntentTabPanel.test.tsx` — 13

## features/histogram

- `src/renderer/features/histogram/components/HistogramCanvas.test.tsx` — 5
- `src/renderer/features/histogram/histogramCanvasLayout.test.ts` — 1
- `src/renderer/features/histogram/histogramGroupColor.test.ts` — 3
- `src/renderer/features/histogram/histogramStore.fetchUrl.test.ts` — 1
- `src/renderer/features/histogram/HistogramView.test.tsx` — 3
- `src/renderer/features/histogram/plotRegistration.test.ts` — 1

## renderer/components

- `src/renderer/components/ActivePlotProperties.test.tsx` — 2
- `src/renderer/components/activeWorkspaceTab.test.ts` — 1
- `src/renderer/components/ProjectBrowserDock.test.tsx` — 2
- `src/renderer/components/TopNav.test.tsx` — 1
- `src/renderer/components/useDockingLayoutModel.test.ts` — 3
- `src/renderer/components/useDockingLayoutSave.test.ts` — 2

## main

- `src/main/backendManager.test.ts` — 3
- `src/main/backendPort.test.ts` — 5

## renderer/shared

- `src/renderer/shared/__tests__/events.test.ts` — 5
- `src/renderer/shared/stores/projectStore.test.ts` — 2

## features/data-coverage

- `src/renderer/features/data-coverage/DataCoveragePlot.test.tsx` — 4
- `src/renderer/features/data-coverage/DataCoverageProperties.test.tsx` — 2

## features/capillary-pressure

- `src/renderer/features/capillary-pressure/CapillaryPressurePlot.test.tsx` — 5

## renderer/lib

- `src/renderer/lib/fetchBackend.test.ts` — 1
- `src/renderer/lib/useClastOSEvents.test.ts` — 4

## features/app

- `src/renderer/features/app/components/StatusBar.test.tsx` — 3

## renderer/hooks

- `src/renderer/hooks/useAppInitialization.test.tsx` — 1
- `src/renderer/hooks/usePlotInstance.test.tsx` — 2

## renderer/plots

- `src/renderer/plots/user_nodes/index.test.ts` — 2

## features/wellCanvas

- `src/renderer/features/wellCanvas/ZoneCreator/nextZonationName.test.ts` — 1

## renderer/properties

- `src/renderer/properties/PropertiesRouter.test.tsx` — 1
