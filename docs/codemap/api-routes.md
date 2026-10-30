# API Route Table

<!-- GENERATED FILE — do not edit by hand. Regenerate with:
     cd backend && python3 backend/scripts/generate_api_routes.py -->

Generated from `backend/api/registry.py` (`ROUTERS`). **179 routes across 6 modules.**

## `backend/api/curves_routes`

| Method | Path | Source |
| --- | --- | --- |
| `GET` | `/curves` | `backend/api/curves_routes/data_route.py:18` |
| `GET` | `/curve-data/{curve_id}` | `backend/api/curves_routes/data_route.py:26` |
| `GET` | `/wells/{well_id}/depth-range` | `backend/api/curves_routes/data_route.py:45` |
| `POST` | `/curves/display-defaults` | `backend/api/curves_routes/display_route.py:22` |
| `GET` | `/wells/{well_id}/auto-layout` | `backend/api/curves_routes/display_route.py:30` |
| `GET` | `/admin/pwls-status` | `backend/api/curves_routes/display_route.py:38` |
| `POST` | `/admin/pwls-sync` | `backend/api/curves_routes/display_route.py:46` |
| `PATCH` | `/curves/{curve_id}/measurement` | `backend/api/curves_routes/measurement_route.py:22` |
| `GET` | `/measurements` | `backend/api/curves_routes/measurement_route.py:34` |

## `backend/api/inventory_routes`

| Method | Path | Source |
| --- | --- | --- |
| `GET` | `/project/inventory` | `backend/api/inventory_routes/get_project_inventory_route.py:14` |
| `GET` | `/project/coverage` | `backend/api/inventory_routes/get_project_coverage_route.py:14` |
| `POST` | `/project/inventory/preview` | `backend/api/inventory_routes/preview_project_inventory_route.py:15` |
| `POST` | `/resolve/columns` | `backend/api/inventory_routes/resolve_columns_route.py:23` |
| `POST` | `/resolve/learn` | `backend/api/inventory_routes/learn_alias_route.py:19` |
| `GET` | `/pwls/browse` | `backend/api/inventory_routes/browse_pwls_route.py:14` |
| `GET` | `/inventory/catalog/assets` | `backend/api/inventory_routes/catalog_route.py:15` |
| `GET` | `/inventory/catalog/sources` | `backend/api/inventory_routes/catalog_route.py:27` |
| `GET` | `/inventory/catalog/briefing` | `backend/api/inventory_routes/catalog_route.py:40` |
| `GET` | `/inventory/catalog/briefings/{briefing_id}` | `backend/api/inventory_routes/catalog_route.py:45` |
| `GET` | `/inventory/catalog/assets/{asset_id}` | `backend/api/inventory_routes/catalog_route.py:52` |
| `GET` | `/inventory/catalog/manifests/{manifest_id}` | `backend/api/inventory_routes/catalog_route.py:60` |

## `backend/api/intent_routes`

| Method | Path | Source |
| --- | --- | --- |
| `GET` | `/intents` | `backend/api/intent_routes/router.py:42` |
| `GET` | `/intents/vocabulary` | `backend/api/intent_routes/router.py:54` |
| `GET` | `/intents/{intent_id}` | `backend/api/intent_routes/router.py:62` |
| `POST` | `/intents/{intent_id}/preview` | `backend/api/intent_routes/router.py:84` |
| `POST` | `/intents` | `backend/api/intent_routes/router.py:94` |
| `POST` | `/intents/active` | `backend/api/intent_routes/router.py:104` |

## `backend/api/agent_routes`

| Method | Path | Source |
| --- | --- | --- |
| `GET` | `/agent/providers` | `backend/api/agent_routes/provider_route.py:8` |
| `GET` | `/agent/manifest` | `backend/api/agent_routes/provider_route.py:13` |
| `GET` | `/agent/profiles` | `backend/api/agent_routes/profiles_route.py:9` |
| `POST` | `/agent/profiles` | `backend/api/agent_routes/profiles_route.py:14` |
| `PATCH` | `/agent/profiles/{profile_id}` | `backend/api/agent_routes/profiles_route.py:19` |
| `DELETE` | `/agent/profiles/{profile_id}` | `backend/api/agent_routes/profiles_route.py:26` |
| `GET` | `/agent/models` | `backend/api/agent_routes/models_route.py:10` |
| `POST` | `/agent/models` | `backend/api/agent_routes/models_route.py:19` |
| `POST` | `/agent/profiles/{profile_id}/connect` | `backend/api/agent_routes/models_route.py:30` |
| `GET` | `/agent/profiles/{profile_id}/local-server/status` | `backend/api/agent_routes/local_server_route.py:10` |
| `POST` | `/agent/profiles/{profile_id}/local-server/start` | `backend/api/agent_routes/local_server_route.py:15` |
| `POST` | `/agent/profiles/{profile_id}/local-server/stop` | `backend/api/agent_routes/local_server_route.py:25` |
| `POST` | `/agent/profiles/{profile_id}/oauth/start` | `backend/api/agent_routes/oauth_route.py:9` |
| `POST` | `/agent/profiles/{profile_id}/oauth/complete` | `backend/api/agent_routes/oauth_route.py:18` |
| `DELETE` | `/agent/profiles/{profile_id}/auth` | `backend/api/agent_routes/oauth_route.py:25` |
| `POST` | `/agent/chat` | `backend/api/agent_routes/chat_route.py:20` |
| `GET` | `/agent/threads` | `backend/api/agent_routes/threads_route.py:10` |
| `GET` | `/agent/threads/{thread_id}` | `backend/api/agent_routes/threads_route.py:15` |
| `DELETE` | `/agent/threads/{thread_id}` | `backend/api/agent_routes/threads_route.py:23` |
| `POST` | `/agent/threads/{thread_id}/cancel` | `backend/api/agent_routes/threads_route.py:28` |
| `GET` | `/agent/threads/{thread_id}/events` | `backend/api/agent_routes/events_route.py:14` |
| `POST` | `/agent/tool-approvals/{approval_id}` | `backend/api/agent_routes/approvals_route.py:20` |
| `POST` | `/agent/tool-approvals/{approval_id}/reject` | `backend/api/agent_routes/approvals_route.py:25` |

## `backend/api`

| Method | Path | Source |
| --- | --- | --- |
| `GET` | `/auth/current-user` | `backend/api/auth.py:9` |
| `GET` | `/agent/commands` | `backend/api/agent_commands.py:17` |
| `POST` | `/agent/commands/dispatch` | `backend/api/agent_commands.py:23` |
| `GET` | `/agent/context` | `backend/api/agent_context.py:11` |
| `PUT` | `/agent/context` | `backend/api/agent_context.py:17` |
| `POST` | `/agent/context/reset` | `backend/api/agent_context.py:23` |
| `POST` | `/projects/create` | `backend/api/projects.py:26` |
| `PATCH` | `/projects/settings` | `backend/api/projects.py:36` |
| `GET` | `/projects/discover` | `backend/api/projects.py:48` |
| `POST` | `/projects/open` | `backend/api/projects.py:53` |
| `POST` | `/projects/close` | `backend/api/projects.py:78` |
| `GET` | `/projects/metadata` | `backend/api/projects.py:86` |
| `GET` | `/projects/wells` | `backend/api/projects.py:96` |
| `PATCH` | `/projects/wells/{well_id}/rename` | `backend/api/project_items.py:21` |
| `PATCH` | `/projects/datasets/{dataset_id}/rename` | `backend/api/project_items.py:44` |
| `PATCH` | `/projects/curves/{curve_id}/rename` | `backend/api/project_items.py:67` |
| `PATCH` | `/projects/zone-datasets/{dataset_id}/rename` | `backend/api/project_items.py:90` |
| `POST` | `/projects/admin/cleanup-empty-curves` | `backend/api/project_items.py:113` |
| `DELETE` | `/projects/wells/{well_id}` | `backend/api/project_items.py:122` |
| `DELETE` | `/projects/datasets/{dataset_id}` | `backend/api/project_items.py:139` |
| `DELETE` | `/projects/curves/{curve_id}` | `backend/api/project_items.py:156` |
| `GET` | `/projects/trash` | `backend/api/project_trash.py:15` |
| `POST` | `/projects/trash/empty` | `backend/api/project_trash.py:23` |
| `POST` | `/projects/trash/{item_type}/{item_id}/restore` | `backend/api/project_trash.py:37` |
| `POST` | `/proposals` | `backend/api/proposals.py:40` |
| `GET` | `/proposals/pending` | `backend/api/proposals.py:58` |
| `GET` | `/proposals/{proposal_id}` | `backend/api/proposals.py:72` |
| `POST` | `/proposals/{proposal_id}/decision` | `backend/api/proposals.py:81` |
| `POST` | `/vault/store` | `backend/api/vault.py:18` |
| `GET` | `/vault/verify/{file_id}` | `backend/api/vault.py:31` |
| `GET` | `/vault/files` | `backend/api/vault.py:43` |
| `GET` | `/load/debug-lasio` | `backend/api/loading_routes.py:41` |
| `POST` | `/load/analyze` | `backend/api/loading_routes.py:47` |
| `POST` | `/load/commit` | `backend/api/loading_commit.py:66` |
| `POST` | `/capillary/analyze` | `backend/api/capillary_pressure.py:44` |
| `POST` | `/capillary/commit` | `backend/api/capillary_pressure.py:56` |
| `POST` | `/capillary/analyze-upload` | `backend/api/capillary_pressure.py:71` |
| `POST` | `/capillary/commit-upload` | `backend/api/capillary_pressure.py:79` |
| `GET` | `/capillary/wells/{well_id}/summary` | `backend/api/capillary_pressure.py:87` |
| `GET` | `/capillary/wells/{well_id}/datasets` | `backend/api/capillary_pressure.py:110` |
| `DELETE` | `/capillary/datasets/{dataset_id}` | `backend/api/capillary_pressure.py:167` |
| `GET` | `/capillary/health` | `backend/api/capillary_pressure.py:179` |
| `GET` | `/sonic/database` | `backend/api/sonic_lab.py:200` |
| `POST` | `/sonic/inspect` | `backend/api/sonic_lab.py:223` |
| `POST` | `/sonic/inspect-upload` | `backend/api/sonic_lab.py:256` |
| `POST` | `/sonic/extract` | `backend/api/sonic_lab.py:283` |
| `POST` | `/sonic/cache/delete` | `backend/api/sonic_lab.py:319` |
| `POST` | `/sonic/section` | `backend/api/sonic_lab.py:346` |
| `POST` | `/sonic/map` | `backend/api/sonic_lab.py:369` |
| `POST` | `/sonic/vendor` | `backend/api/sonic_lab.py:387` |
| `POST` | `/sonic/waveform-info` | `backend/api/sonic_lab.py:405` |
| `POST` | `/sonic/run` | `backend/api/sonic_lab.py:447` |
| `GET` | `/sonic/jobs` | `backend/api/sonic_lab.py:506` |
| `GET` | `/sonic/job/{job_id}` | `backend/api/sonic_lab.py:511` |
| `POST` | `/sonic/job/{job_id}/cancel` | `backend/api/sonic_lab.py:519` |
| `DELETE` | `/sonic/job/{job_id}` | `backend/api/sonic_lab.py:527` |
| `GET` | `/sonic/job/{job_id}/projection` | `backend/api/sonic_lab.py:533` |
| `GET` | `/sonic/job/{job_id}/picks` | `backend/api/sonic_lab.py:555` |
| `POST` | `/sonic/job/{job_id}/picks` | `backend/api/sonic_lab.py:580` |
| `POST` | `/sonic/job/{job_id}/commit` | `backend/api/sonic_lab.py:600` |
| `GET` | `/canvases` | `backend/api/canvases.py:47` |
| `GET` | `/canvases/{canvas_id}` | `backend/api/canvases.py:56` |
| `POST` | `/canvases` | `backend/api/canvases.py:65` |
| `PUT` | `/canvases/{canvas_id}` | `backend/api/canvases.py:74` |
| `DELETE` | `/canvases/{canvas_id}` | `backend/api/canvases.py:83` |
| `GET` | `/canvases` | `backend/api/canvases.py:47` |
| `GET` | `/canvases/{canvas_id}` | `backend/api/canvases.py:56` |
| `POST` | `/canvases` | `backend/api/canvases.py:65` |
| `PUT` | `/canvases/{canvas_id}` | `backend/api/canvases.py:74` |
| `DELETE` | `/canvases/{canvas_id}` | `backend/api/canvases.py:83` |
| `GET` | `/crossplot/data` | `backend/api/crossplot.py:19` |
| `GET` | `/crossplot/mineral-lines` | `backend/api/crossplot.py:31` |
| `POST` | `/crossplot/resolve-curve` | `backend/api/crossplot.py:41` |
| `POST` | `/crossplot/trendline/classical` | `backend/api/crossplot.py:51` |
| `POST` | `/crossplot/trendline/ml` | `backend/api/crossplot.py:63` |
| `GET` | `/crossplot/data` | `backend/api/crossplot.py:19` |
| `GET` | `/crossplot/mineral-lines` | `backend/api/crossplot.py:31` |
| `POST` | `/crossplot/resolve-curve` | `backend/api/crossplot.py:41` |
| `POST` | `/crossplot/trendline/classical` | `backend/api/crossplot.py:51` |
| `POST` | `/crossplot/trendline/ml` | `backend/api/crossplot.py:63` |
| `GET` | `/histogram/data` | `backend/api/histogram.py:20` |
| `GET` | `/histogram/data` | `backend/api/histogram.py:20` |
| `GET` | `/formation-tops/{well_id}` | `backend/api/formation_tops_compat.py:10` |
| `POST` | `/scope/resolve` | `backend/api/scope.py:10` |
| `GET` | `/user-nodes` | `backend/api/user_nodes.py:12` |
| `GET` | `/user-nodes/{node_id}` | `backend/api/user_nodes.py:24` |
| `GET` | `/user-nodes/{node_id}/source` | `backend/api/user_nodes.py:31` |
| `POST` | `/user-nodes/project-contracts` | `backend/api/user_nodes.py:42` |
| `POST` | `/user-nodes/{node_id}/run` | `backend/api/user_nodes.py:50` |
| `POST` | `/user-nodes/{node_id}/warm` | `backend/api/user_nodes.py:58` |
| `POST` | `/user-nodes/{node_id}/run-scoped` | `backend/api/user_nodes.py:66` |
| `POST` | `/user-nodes/{node_id}/run-scoped-and-persist` | `backend/api/user_nodes.py:74` |
| `POST` | `/user-nodes/{node_id}/run-and-persist` | `backend/api/user_nodes.py:82` |
| `POST` | `/workflow/scope/oracle` | `backend/api/workflow_scope_oracle.py:23` |
| `GET` | `/workflow/manifest` | `backend/api/workflow_runner.py:40` |
| `POST` | `/workflow/run` | `backend/api/workflow_runner.py:45` |
| `GET` | `/workflow/run/{run_id}` | `backend/api/workflow_runner.py:55` |
| `GET` | `/workflow/instances` | `backend/api/workflow_runner.py:63` |
| `GET` | `/workflow/instances/{workflow_id}` | `backend/api/workflow_runner.py:71` |
| `PUT` | `/workflow/instances/{workflow_id}` | `backend/api/workflow_runner.py:79` |
| `DELETE` | `/workflow/instances/{workflow_id}` | `backend/api/workflow_runner.py:93` |
| `GET` | `/workflow/models` | `backend/api/workflow_runner.py:102` |
| `GET` | `/workflow/models/{model_id}` | `backend/api/workflow_runner.py:110` |
| `PUT` | `/workflow/models/{model_id}` | `backend/api/workflow_runner.py:118` |
| `DELETE` | `/workflow/models/{model_id}` | `backend/api/workflow_runner.py:130` |
| `GET` | `/ontology/types` | `backend/api/ontology.py:21` |
| `GET` | `/ontology/search` | `backend/api/ontology.py:26` |
| `GET` | `/ontology/objects/{object_type}/{object_id}` | `backend/api/ontology.py:41` |
| `GET` | `/ontology/links` | `backend/api/ontology.py:58` |
| `POST` | `/zones/datasets` | `backend/api/zones_datasets.py:15` |
| `GET` | `/zones/datasets` | `backend/api/zones_datasets.py:29` |
| `GET` | `/zones/datasets/{dataset_id}` | `backend/api/zones_datasets.py:38` |
| `PATCH` | `/zones/datasets/{dataset_id}` | `backend/api/zones_datasets.py:49` |
| `DELETE` | `/zones/datasets/{dataset_id}` | `backend/api/zones_datasets.py:63` |
| `POST` | `/zones/datasets/{dataset_id}/edit` | `backend/api/zones_edit.py:11` |
| `POST` | `/zones/datasets/{dataset_id}/undo` | `backend/api/zones_edit.py:29` |
| `GET` | `/zones/datasets/{dataset_id}/journal` | `backend/api/zones_edit.py:44` |
| `POST` | `/depth-align/save` | `backend/api/depth_align.py:32` |
| `POST` | `/depth-align/review` | `backend/api/depth_align.py:60` |
| `POST` | `/depth-shift/tables` | `backend/api/depth_shift.py:36` |
| `GET` | `/depth-shift/tables` | `backend/api/depth_shift.py:47` |
| `GET` | `/depth-shift/tables/{table_id}` | `backend/api/depth_shift.py:56` |
| `DELETE` | `/depth-shift/tables/{table_id}` | `backend/api/depth_shift.py:67` |
| `POST` | `/depth-shift/apply` | `backend/api/depth_shift.py:77` |
| `GET` | `/events/drain` | `backend/api/events.py:9` |

## `backend/api/import_commit`

| Method | Path | Source |
| --- | --- | --- |
| `POST` | `/import/fingerprint` | `backend/api/import_commit/fingerprint_route.py:14` |
| `POST` | `/import/parse-xlsx` | `backend/api/import_commit/parse_xlsx_route.py:23` |
| `POST` | `/import/validate` | `backend/api/import_commit/validate_route.py:14` |
| `POST` | `/import/commit` | `backend/api/import_commit/commit_route.py:15` |
