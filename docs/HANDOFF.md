# ClastOS Handoff — PWLS + Import Wizard Recovery

**Last agent:** Codex
**Date:** 2026-04-14

## Completed
- Fixed legacy-project startup failure when opening existing DuckDB projects whose `pwls_curve_tool_map` / `pwls_curve_aliases` tables predated the recovered PWLS schema.
  - [backend/database/tables/tables_catalog.py](/Users/evaristo_ariza/ClastOS/backend/database/tables/tables_catalog.py) now adds missing legacy columns and backfills `mnemonic_norm` before creating indexes.
  - [backend/tests/test_catalog_table_migrations.py](/Users/evaristo_ariza/ClastOS/backend/tests/test_catalog_table_migrations.py) locks the migration path with regression coverage.
- Reconstructed the lost PWLS/import-wizard implementation from the saved local transcript and restored it into the `main` worktree.
- Added Layer 0 catalog infrastructure:
  - [backend/database/tables/tables_catalog.py](/Users/evaristo_ariza/ClastOS/backend/database/tables/tables_catalog.py)
  - [backend/database/seed_pwls.py](/Users/evaristo_ariza/ClastOS/backend/database/seed_pwls.py)
  - schema wiring in [backend/database/schema.py](/Users/evaristo_ariza/ClastOS/backend/database/schema.py)
- Added Layer 1 Import Wizard discrete-data schema:
  - [backend/database/tables/tables_import_wizard.py](/Users/evaristo_ariza/ClastOS/backend/database/tables/tables_import_wizard.py)
  - RCA / SCAL / sidecar / correction_log / file_fingerprints tables
- Added Layer 2 resolver and validation services:
  - [backend/services/measurement_resolver.py](/Users/evaristo_ariza/ClastOS/backend/services/measurement_resolver.py)
  - [backend/services/unit_conversion.py](/Users/evaristo_ariza/ClastOS/backend/services/unit_conversion.py)
  - [backend/services/dataset_validation.py](/Users/evaristo_ariza/ClastOS/backend/services/dataset_validation.py)
- Added Layer 5/6 backend APIs:
  - [backend/api/inventory.py](/Users/evaristo_ariza/ClastOS/backend/api/inventory.py)
  - [backend/api/import_commit.py](/Users/evaristo_ariza/ClastOS/backend/api/import_commit.py)
  - measurement edit / list support in [backend/api/curves.py](/Users/evaristo_ariza/ClastOS/backend/api/curves.py)
- Restored LAS fallback measurement resolution in [backend/loaders/las_header_parser.py](/Users/evaristo_ariza/ClastOS/backend/loaders/las_header_parser.py).
- Restored the frontend import wizard feature:
  - [src/renderer/features/import-wizard/index.ts](/Users/evaristo_ariza/ClastOS/src/renderer/features/import-wizard/index.ts)
  - [store/importWizardStore.ts](/Users/evaristo_ariza/ClastOS/src/renderer/features/import-wizard/store/importWizardStore.ts)
  - [components/ImportWizardPanel.tsx](/Users/evaristo_ariza/ClastOS/src/renderer/features/import-wizard/components/ImportWizardPanel.tsx)
  - [components/ColumnMappingGrid.tsx](/Users/evaristo_ariza/ClastOS/src/renderer/features/import-wizard/components/ColumnMappingGrid.tsx)
- Mounted the wizard into the app shell and restored entry points from:
  - [src/renderer/features/app/components/MainLayout.tsx](/Users/evaristo_ariza/ClastOS/src/renderer/features/app/components/MainLayout.tsx)
  - [src/renderer/features/app/components/Toolbar.tsx](/Users/evaristo_ariza/ClastOS/src/renderer/features/app/components/Toolbar.tsx)
  - [src/renderer/features/project-browser/components/ProjectContextMenu.tsx](/Users/evaristo_ariza/ClastOS/src/renderer/features/project-browser/components/ProjectContextMenu.tsx)
- Added backend tests:
  - [backend/tests/test_measurement_resolver.py](/Users/evaristo_ariza/ClastOS/backend/tests/test_measurement_resolver.py)
  - [backend/tests/test_unit_conversion_validation.py](/Users/evaristo_ariza/ClastOS/backend/tests/test_unit_conversion_validation.py)

## Verification
- `cd backend && python -m pytest tests/ -v -q`
  - Result: `95 passed, 1 skipped`
- `npm run typecheck --silent`
  - Result: passed

## Next
- Decide whether to commit the repo-root `PWLS/` bundle as the canonical checked-in source for catalog seeding.
- Decide whether to add `python-multipart` to the backend environment.
  - Current behavior: `/import/parse-xlsx` exists but returns `501` when multipart support is unavailable.
- Wire source-unit capture from the frontend grid into `/import/commit`.
  - The backend conversion path exists; the UI currently sends `source_unit: null`.
- Add richer import preview UX from the spec:
  - per-row editing
  - OCR/PDF path
  - sheet selection
  - duplicate-sample detection beyond file fingerprinting

## Warnings
- The recovered implementation was replayed from transcript state, then adapted to the current repo and Python 3.9 runtime.
- `backend/database/seed_pwls.py` now prefers the repo-root `PWLS/` directory and maps `properties.json` into the `pwls_properties` seed.
- If the repo-root bundle is missing or incomplete, the seeder still falls back to a small built-in PWLS subset so the app boots and tests pass.
- `backend/api/import_commit.py` conditionally exposes usable XLSX upload only when `python-multipart` is installed.
- `backend/main.py` still uses FastAPI `@app.on_event(...)` and emits the existing deprecation warnings seen in test output.
