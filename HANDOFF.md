Last agent: Codex
Completed:
  - Audited all requested crossplot frontend/backend files against `AGENTS.md` and wrote `docs/AUDIT_CROSSPLOT.md`.
  - Removed untyped `any` usage from the audited crossplot TypeScript files.
  - Added missing Python type hints in `backend/tests/test_crossplot.py`, `backend/petrophysics/equations/__init__.py`, and `backend/api/crossplot.py`.
  - Added explicit try/except wrapping around helper DB functions in `backend/api/crossplot.py`.
  - Reduced `src/renderer/features/crossplot/components/BottomBar.tsx` and `src/renderer/features/crossplot/components/TabBar.tsx` under the 80-line cap.
  - Verified `backend/tests/test_crossplot.py`, `backend/tests/test_multi_well_trendline.py`, the full backend test suite, and frontend typecheck all pass.

Audit findings summary:
  - Largest remaining violations are structural: oversized crossplot files, empty frontend registry files, and `backend/api/crossplot.py` still violating the three-layer architecture by keeping SQL/numpy/model logic in the API layer.
  - Frontend trendline/template registration is still hardcoded in panels instead of registry modules.
  - Backend trendline equation modules still expose `evaluate()` in addition to `EQUATION` + `compute()`.

What was fixed:
  - Bare `any` in audited crossplot TS files.
  - Missing Python type hints in the audited crossplot backend/test files.
  - Missing try/catch on helper DB functions in `backend/api/crossplot.py`.
  - Small file-size violations that could be corrected without structural refactor.

What was logged as tech debt:
  - `backend/api/crossplot.py` architecture split into service/petrophysics layers.
  - Oversized crossplot UI/store/test files that require decomposition to satisfy the 80-line rule.
  - Empty `templates/` and `trendlines/` frontend registry files and the hardcoded trendline/template wiring around them.
  - Single-export violations that would require type/module extraction.

Next:
  - Split `backend/api/crossplot.py` into thin API routes plus service/petrophysics modules.
  - Decompose oversized crossplot frontend files (`crossplotStore`, `PlotCanvas`, panels, `types.ts`) to meet the 80-line rule.
  - Implement real frontend registries for trendlines/templates and move hardcoded menu/config metadata into one-file-per-item modules.

Warnings:
  - `docs/AUDIT_CROSSPLOT.md` reflects current verified state after the safe compliance fixes, not the pre-fix snapshot.
  - The default shell `python` points at a system interpreter without `pytest`; use `PATH=/opt/homebrew/Caskroom/miniforge/base/bin:$PATH python -m pytest ...` for backend verification in this environment.
  - Test results: `backend/tests/test_crossplot.py` = 25 passed, `backend/tests/test_multi_well_trendline.py` = 1 passed, full backend suite = 77 passed, `npm run typecheck --silent` = clean.
