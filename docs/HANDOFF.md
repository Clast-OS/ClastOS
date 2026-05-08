# ClastOS Handoff — Backend Suite Setup Time Cut Roughly In Half

**Last agent:** Codex
**Date:** 2026-05-08

## Completed

- Fixed the backend test-infrastructure slowdown that made the suite feel hung even when individual tests passed
- Updated [backend/main.py](/Users/evaristo_ariza/ClastOS/backend/main.py:1) so pytest runs skip PWLS background sync and the janitor loop via `CLASTOS_DISABLE_BACKGROUND_TASKS=1`
- Updated [backend/tests/conftest.py](/Users/evaristo_ariza/ClastOS/backend/tests/conftest.py:1) so `las_parser_db` is opt-in instead of `autouse`, and attached it only to the LAS parser test modules that actually need alias/null-registry seeding
- Added [backend/tests/test_main_startup.py](/Users/evaristo_ariza/ClastOS/backend/tests/test_main_startup.py:1) to lock down the background-task startup guard
- Measured backend suite runtime improvement from about `8m50s` to about `4m30s` on the same machine (`240 passed, 1 skipped` both times)

## Verification

- `cd backend && python -m pytest tests/test_main_startup.py tests/test_project_open_no_pwls_sync.py -q`
- `cd backend && python -m pytest tests/test_las_parser_basic.py tests/test_las_parser_nulls.py tests/test_las_parser_edge_cases.py tests/test_las_parser_units.py -q`
- `cd backend && python -m pytest tests/ -q --durations=25`

## Next

- If the suite still needs to come down further, the next hotspots are the repeated `TestClient`/DuckDB setup fixtures around curves/canvas/workflow tests, which still show up at roughly `2.0s–2.4s` setup per test in the durations report

## Warnings

- `AGENTS.md` references `docs/ProductBible.md`, but this checkout keeps the spec at `/Users/evaristo_ariza/ClastOS/ProductBible.md`
- There are unrelated uncommitted edits in `src/renderer/features/canvas/hooks/*` and `AGENTS.md`; this task did not modify those files
