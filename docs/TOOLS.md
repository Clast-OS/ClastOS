# Agent Tool Catalog

<!-- GENERATED FILE — do not edit by hand. Run:
     cd backend && python3 backend/scripts/generate_tool_catalog.py -->

Generated from `backend/agent/tools/__init__.py`.
**109 tools.** Lookup a tool by name here before grepping the codebase.

## Domain Routing

`get_tools_for_domain(domain)` returns exactly these tools per domain. An unknown domain falls back to the full set.

| Domain | Tools | Names |
| --- | --- | --- |
| `admin` | 31 | `get_app_context`, `get_current_user`, `get_project_inventory`, `list_projects`, `read_project_metadata`, `open_project`, … (+25) |
| `canvas` | 6 | `list_canvases`, `get_canvas`, `create_canvas`, `update_canvas`, `delete_canvas`, `add_curve_to_canvas` |
| `chat` | 21 | `list_wells`, `list_datasets`, `get_coverage_matrix`, `inventory_dlis_holdings`, `list_user_node_capabilities`, `search_user_node_capabilities`, … (+15) |
| `data` | 58 | `list_wells`, `list_datasets`, `get_coverage_matrix`, `list_curves`, `list_measurements`, `read_curve_data`, … (+52) |
| `petrophysics` | 20 | `list_user_node_capabilities`, `search_user_node_capabilities`, `list_sops`, `resolve_sop`, `preview_sop_plan`, `execute_sop_plan`, … (+14) |
| `sop` | 16 | `list_user_node_capabilities`, `search_user_node_capabilities`, `list_sops`, `resolve_sop`, `preview_sop_plan`, `execute_sop_plan`, … (+10) |

## Tools by Module

### `backend/agent/tools/archive.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `get_recon_status` | no | Poll a background archive survey. |
| `hash_archive_files` | no | Hash one batch of archive files (full MD5 under the threshold, head/tail sample above). |
| `scan_archive` | no | Page through an external archive folder: extension histogram plus one page of file rows. |
| `start_archive_recon` | no | Start a background survey of a huge archive (walk, hash, LAS sweep, per-well summary). |
| `sweep_las_headers` | no | Header-sweep one batch of archive LAS files (max 25): well, depth range, null, units, curve lis… |
| `wait_recon_status` | no | Wait for a background archive survey to finish (one call, no polling loop) and return its per-w… |

### `backend/agent/tools/canvas.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `create_canvas` | yes |  |
| `delete_canvas` | yes |  |
| `get_canvas` | no |  |
| `list_canvases` | no |  |
| `update_canvas` | yes |  |

### `backend/agent/tools/catalog.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `browse_pwls` | no |  |
| `learn_alias` | yes |  |
| `resolve_columns` | no |  |

### `backend/agent/tools/context_guard.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `add_curve_to_canvas` | yes |  |
| `create_zone_dataset` | yes |  |
| `delete_zone_dataset` | yes |  |
| `edit_zones` | yes |  |
| `patch_zone_dataset` | yes |  |
| `undo_zone_edit` | yes |  |

### `backend/agent/tools/crossplot_read_tools.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `get_crossplot_data` | no |  |
| `get_mineral_lines` | no |  |
| `resolve_crossplot_curve` | no |  |

### `backend/agent/tools/crossplot_ui_tools.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `add_crossplot_filter` | no |  |
| `add_crossplot_trendline` | no |  |
| `clear_crossplot_filters` | no |  |
| `open_crossplot` | no | Open a new crossplot. |
| `set_crossplot_axes` | no |  |
| `set_crossplot_datasets` | no | Replace or append wells/datasets on the active crossplot while keeping its current axes and dis… |
| `set_crossplot_display` | no |  |
| `set_crossplot_endpoint` | yes | Set a user-node endpoint point on the active crossplot, such as NPHI shale = 0.45 across all we… |
| `set_crossplot_interval` | no |  |

### `backend/agent/tools/curves.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `get_curve_display_defaults` | no |  |
| `get_pwls_status` | no |  |
| `get_well_auto_layout` | no |  |
| `get_well_depth_range` | no |  |
| `list_curves` | no |  |
| `list_measurements` | no |  |
| `read_curve_data` | no |  |

### `backend/agent/tools/dlis.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `analyze_dlis` | no | Describe DLIS holdings from headers only: logical files, frames, channels. |
| `inventory_dlis_holdings` | no | List DLIS holdings per well from filenames and caller hints. |

### `backend/agent/tools/histogram.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `open_histogram` | no | Open a histogram in the Analysis Workspace for one curve across selected wells or datasets. |
| `set_histogram_datasets` | no | Replace or append wells/datasets on the active histogram while keeping its current curve and di… |

### `backend/agent/tools/import_las.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `analyze_las` | no | Preview a vault LAS file from headers only: well, depth range, curves. |
| `commit_import` | yes |  |
| `commit_log` | yes | Commit one vault LAS/DLIS file as log curves (DLIS loads every frame as a frame-named dataset;… |
| `load_files_from_folder` | no | Load every LAS/DLIS file in one folder into the active project. |

### `backend/agent/tools/intents.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `activate_inventory_intent` | no |  |
| `execute_inventory_intent` | yes | Run a compiled intent. |
| `get_active_intent` | no | The inventory intent currently active for this project, if any. |
| `get_intent` | no |  |
| `list_intents` | no | List the inventory intents the user saved, with what each one looks for. |
| `preview_inventory_intent` | no | Compile an intent into a read-only plan: wells matched, gaps, exclusions. |

### `backend/agent/tools/inventory.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `get_coverage_matrix` | no | Well-by-family coverage from committed rollups (presence, depth span, validity). |
| `list_datasets` | no | Datasets for one well out of the ontology-built well tree. |
| `list_wells` | no | Nested well tree for the active project, built by the ontology view. |

### `backend/agent/tools/inventory_briefing.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `build_inventory_briefing` | no |  |
| `get_inventory_briefing` | no |  |

### `backend/agent/tools/inventory_probe.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `inspect_inventory_asset` | no |  |
| `probe_document` | no |  |
| `probe_table` | no |  |
| `resolve_inventory_semantics` | no |  |
| `search_inventory` | no |  |
| `stage_document_evidence` | no |  |

### `backend/agent/tools/inventory_recommendations.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `build_inventory_load_plan` | no |  |
| `get_inventory_manifest` | no |  |

### `backend/agent/tools/measurement_matrix.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `build_measurement_matrix` | no | Return the per-well measurement availability matrix (what can be loaded). |
| `inventory_digital_logs` | no | Read LAS/DLIS/LIS structure for a source and persist per-curve semantics. |

### `backend/agent/tools/metadata.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `delete_curve` | yes |  |
| `delete_dataset` | yes |  |
| `delete_well` | yes |  |
| `rename_curve` | yes |  |
| `rename_dataset` | yes |  |
| `rename_well` | yes |  |
| `rename_zone_dataset` | yes |  |
| `update_curve_measurement` | yes |  |

### `backend/agent/tools/ocr.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `ocr_asset` | no |  |
| `ocr_status` | no |  |

### `backend/agent/tools/ontology.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `get_ontology_object` | no | Fetch one ontology object (well, dataset, curve, top, zone, file, workflow) by type and id. |
| `list_ontology_links` | no | List outbound links (well-has-dataset, dataset-has-curve, lineage, tops, zones) for one object. |
| `search_ontology_objects` | no | Search ontology objects by label inside the active project. |

### `backend/agent/tools/project.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `close_project` | yes |  |
| `get_app_context` | no |  |
| `get_current_user` | no |  |
| `get_project_inventory` | no |  |
| `list_projects` | no |  |
| `open_project` | yes |  |
| `read_project_metadata` | no |  |

### `backend/agent/tools/skills.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `get_skill` | no | Read one skill playbook by id before following it. |
| `list_skills` | no | List database-investigation skills: id, track, when to use or skip, and follow-ups. |

### `backend/agent/tools/sops.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `execute_sop_plan` | yes | Execute a previously previewed SOP plan and persist declared outputs. |
| `list_sops` | no | List project SOP definitions from the active project's UserSOPs folder. |
| `list_user_node_capabilities` | no | List active valid user-node capabilities discoverable in the active project. |
| `preview_sop_plan` | no | Preview an SOP execution plan without running or writing outputs. |
| `resolve_sop` | no | Resolve a slash SOP command or alias, such as /VShale_for_CRAIGS. |
| `search_user_node_capabilities` | no | Search user-node capabilities by intent, method, or measurement. |

### `backend/agent/tools/ui_actions.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `navigate_to_well` | no |  |
| `open_agent_panel` | no |  |
| `open_import_wizard` | no |  |
| `open_settings` | no |  |
| `switch_view` | no |  |

### `backend/agent/tools/vault.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `list_vault_files` | no |  |
| `store_vault_file` | yes |  |
| `verify_vault_file` | no |  |

### `backend/agent/tools/well_inventory.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `build_well_inventory` | no | Build the comprehensive per-well inventory from the persisted catalog. |
| `scan_facies_workbooks` | no | Scan facies/lithology interpretation workbooks into staged per-well intervals. |

### `backend/agent/tools/zones.py`

| Tool | Approval | Purpose |
| --- | --- | --- |
| `get_zone_dataset` | no |  |
| `get_zone_journal` | no |  |
| `list_zone_datasets` | no |  |

## Name Index

| Tool | Module | Domains |
| --- | --- | --- |
| `activate_inventory_intent` | `backend/agent/tools/intents.py` | `chat`, `data` |
| `add_crossplot_filter` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `add_crossplot_trendline` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `add_curve_to_canvas` | `backend/agent/tools/context_guard.py` | `canvas` |
| `analyze_dlis` | `backend/agent/tools/dlis.py` | `data` |
| `analyze_las` | `backend/agent/tools/import_las.py` | `data` |
| `browse_pwls` | `backend/agent/tools/catalog.py` | `data` |
| `build_inventory_briefing` | `backend/agent/tools/inventory_briefing.py` | `data` |
| `build_inventory_load_plan` | `backend/agent/tools/inventory_recommendations.py` | `data` |
| `build_measurement_matrix` | `backend/agent/tools/measurement_matrix.py` | `data` |
| `build_well_inventory` | `backend/agent/tools/well_inventory.py` | `data` |
| `clear_crossplot_filters` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `close_project` | `backend/agent/tools/project.py` | `admin` |
| `commit_import` | `backend/agent/tools/import_las.py` | `data` |
| `commit_log` | `backend/agent/tools/import_las.py` | `data` |
| `create_canvas` | `backend/agent/tools/canvas.py` | `canvas` |
| `create_zone_dataset` | `backend/agent/tools/context_guard.py` | `admin` |
| `delete_canvas` | `backend/agent/tools/canvas.py` | `canvas` |
| `delete_curve` | `backend/agent/tools/metadata.py` | `admin` |
| `delete_dataset` | `backend/agent/tools/metadata.py` | `admin` |
| `delete_well` | `backend/agent/tools/metadata.py` | `admin` |
| `delete_zone_dataset` | `backend/agent/tools/context_guard.py` | `admin` |
| `edit_zones` | `backend/agent/tools/context_guard.py` | `admin` |
| `execute_inventory_intent` | `backend/agent/tools/intents.py` | `chat`, `data` |
| `execute_sop_plan` | `backend/agent/tools/sops.py` | `chat`, `data`, `petrophysics`, `sop` |
| `get_active_intent` | `backend/agent/tools/intents.py` | `chat`, `data` |
| `get_app_context` | `backend/agent/tools/project.py` | `admin` |
| `get_canvas` | `backend/agent/tools/canvas.py` | `canvas` |
| `get_coverage_matrix` | `backend/agent/tools/inventory.py` | `chat`, `data`, `sop` |
| `get_crossplot_data` | `backend/agent/tools/crossplot_read_tools.py` | `petrophysics` |
| `get_current_user` | `backend/agent/tools/project.py` | `admin` |
| `get_curve_display_defaults` | `backend/agent/tools/curves.py` | `data`, `sop` |
| `get_intent` | `backend/agent/tools/intents.py` | `chat`, `data` |
| `get_inventory_briefing` | `backend/agent/tools/inventory_briefing.py` | `data` |
| `get_inventory_manifest` | `backend/agent/tools/inventory_recommendations.py` | `data` |
| `get_mineral_lines` | `backend/agent/tools/crossplot_read_tools.py` | `petrophysics` |
| `get_ontology_object` | `backend/agent/tools/ontology.py` | `chat`, `data` |
| `get_project_inventory` | `backend/agent/tools/project.py` | `admin` |
| `get_pwls_status` | `backend/agent/tools/curves.py` | `data`, `sop` |
| `get_recon_status` | `backend/agent/tools/archive.py` | `data` |
| `get_skill` | `backend/agent/tools/skills.py` | `chat`, `data` |
| `get_well_auto_layout` | `backend/agent/tools/curves.py` | `data`, `sop` |
| `get_well_depth_range` | `backend/agent/tools/curves.py` | `data`, `sop` |
| `get_zone_dataset` | `backend/agent/tools/zones.py` | `admin` |
| `get_zone_journal` | `backend/agent/tools/zones.py` | `admin` |
| `hash_archive_files` | `backend/agent/tools/archive.py` | `data` |
| `inspect_inventory_asset` | `backend/agent/tools/inventory_probe.py` | `data` |
| `inventory_digital_logs` | `backend/agent/tools/measurement_matrix.py` | `data` |
| `inventory_dlis_holdings` | `backend/agent/tools/dlis.py` | `chat`, `data` |
| `learn_alias` | `backend/agent/tools/catalog.py` | `data` |
| `list_canvases` | `backend/agent/tools/canvas.py` | `canvas` |
| `list_curves` | `backend/agent/tools/curves.py` | `data`, `sop` |
| `list_datasets` | `backend/agent/tools/inventory.py` | `chat`, `data`, `sop` |
| `list_intents` | `backend/agent/tools/intents.py` | `chat`, `data` |
| `list_measurements` | `backend/agent/tools/curves.py` | `data`, `sop` |
| `list_ontology_links` | `backend/agent/tools/ontology.py` | `chat`, `data` |
| `list_projects` | `backend/agent/tools/project.py` | `admin` |
| `list_skills` | `backend/agent/tools/skills.py` | `chat`, `data` |
| `list_sops` | `backend/agent/tools/sops.py` | `chat`, `data`, `petrophysics`, `sop` |
| `list_user_node_capabilities` | `backend/agent/tools/sops.py` | `chat`, `data`, `petrophysics`, `sop` |
| `list_vault_files` | `backend/agent/tools/vault.py` | `admin` |
| `list_wells` | `backend/agent/tools/inventory.py` | `chat`, `data`, `sop` |
| `list_zone_datasets` | `backend/agent/tools/zones.py` | `admin` |
| `load_files_from_folder` | `backend/agent/tools/import_las.py` | `data` |
| `navigate_to_well` | `backend/agent/tools/ui_actions.py` | `admin` |
| `ocr_asset` | `backend/agent/tools/ocr.py` | `data` |
| `ocr_status` | `backend/agent/tools/ocr.py` | `data` |
| `open_agent_panel` | `backend/agent/tools/ui_actions.py` | `admin` |
| `open_crossplot` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `open_histogram` | `backend/agent/tools/histogram.py` | `petrophysics` |
| `open_import_wizard` | `backend/agent/tools/ui_actions.py` | `admin` |
| `open_project` | `backend/agent/tools/project.py` | `admin` |
| `open_settings` | `backend/agent/tools/ui_actions.py` | `admin` |
| `patch_zone_dataset` | `backend/agent/tools/context_guard.py` | `admin` |
| `preview_inventory_intent` | `backend/agent/tools/intents.py` | `chat`, `data` |
| `preview_sop_plan` | `backend/agent/tools/sops.py` | `chat`, `data`, `petrophysics`, `sop` |
| `probe_document` | `backend/agent/tools/inventory_probe.py` | `data` |
| `probe_table` | `backend/agent/tools/inventory_probe.py` | `data` |
| `read_curve_data` | `backend/agent/tools/curves.py` | `data`, `sop` |
| `read_project_metadata` | `backend/agent/tools/project.py` | `admin` |
| `rename_curve` | `backend/agent/tools/metadata.py` | `admin` |
| `rename_dataset` | `backend/agent/tools/metadata.py` | `admin` |
| `rename_well` | `backend/agent/tools/metadata.py` | `admin` |
| `rename_zone_dataset` | `backend/agent/tools/metadata.py` | `admin` |
| `resolve_columns` | `backend/agent/tools/catalog.py` | `data` |
| `resolve_crossplot_curve` | `backend/agent/tools/crossplot_read_tools.py` | `petrophysics` |
| `resolve_inventory_semantics` | `backend/agent/tools/inventory_probe.py` | `data` |
| `resolve_sop` | `backend/agent/tools/sops.py` | `chat`, `data`, `petrophysics`, `sop` |
| `scan_archive` | `backend/agent/tools/archive.py` | `data` |
| `scan_facies_workbooks` | `backend/agent/tools/well_inventory.py` | `data` |
| `search_inventory` | `backend/agent/tools/inventory_probe.py` | `data` |
| `search_ontology_objects` | `backend/agent/tools/ontology.py` | `chat`, `data` |
| `search_user_node_capabilities` | `backend/agent/tools/sops.py` | `chat`, `data`, `petrophysics`, `sop` |
| `set_crossplot_axes` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `set_crossplot_datasets` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `set_crossplot_display` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `set_crossplot_endpoint` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `set_crossplot_interval` | `backend/agent/tools/crossplot_ui_tools.py` | `petrophysics` |
| `set_histogram_datasets` | `backend/agent/tools/histogram.py` | `petrophysics` |
| `stage_document_evidence` | `backend/agent/tools/inventory_probe.py` | `data` |
| `start_archive_recon` | `backend/agent/tools/archive.py` | `data` |
| `store_vault_file` | `backend/agent/tools/vault.py` | `admin` |
| `sweep_las_headers` | `backend/agent/tools/archive.py` | `data` |
| `switch_view` | `backend/agent/tools/ui_actions.py` | `admin` |
| `undo_zone_edit` | `backend/agent/tools/context_guard.py` | `admin` |
| `update_canvas` | `backend/agent/tools/canvas.py` | `canvas` |
| `update_curve_measurement` | `backend/agent/tools/metadata.py` | `admin` |
| `verify_vault_file` | `backend/agent/tools/vault.py` | `admin` |
| `wait_recon_status` | `backend/agent/tools/archive.py` | `data` |
