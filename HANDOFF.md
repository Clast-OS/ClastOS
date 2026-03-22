Last agent: Codex
Completed:
  - Split `backend/api/crossplot.py` into thin routes and moved data/trendline logic into `backend/services/` and `backend/petrophysics/trendlines/`.
  - Split the oversized crossplot frontend store, canvas, panel, and type modules into same-folder helper files under the 80-line cap.
  - Split `CurveSearchSelect.tsx`, added frontend trendline/filter/template registries, and removed obsolete backend equation `evaluate()` exports.
  - Rewrote `docs/AUDIT_CROSSPLOT.md` to reflect the current verified state.
  - Verified scoped crossplot pytest, full backend pytest, and frontend typecheck all pass.

Audit findings summary:
  - Priority 1 audit issues are cleared.
  - Priority 2 audit issues are cleared.
  - Remaining logged tech debt is `backend/tests/test_crossplot.py` staying above the 80-line cap.

What was fixed:
  - Thin API routing in `backend/api/crossplot.py` with no SQL/numpy/scipy/sklearn in the route layer.
  - New backend crossplot service helpers and pure petrophysics trendline modules.
  - New frontend helper files for `crossplotStore`, `PlotCanvas`, `TrendlinesPanel`, `FiltersPanel`, `DatasetPanel`, `AxesPanel`, `DisplayPanel`, and `types/`.
  - Frontend registry discovery under `src/renderer/features/crossplot/trendlines/`, `filters/`, and `templates/`.
  - `CurveSearchSelect.tsx` split plus type-only export separation.

What was logged as tech debt:
  - `backend/tests/test_crossplot.py` remains 722 lines; splitting it would be a larger test refactor and was intentionally deferred.

Next:
  - If strict single-export enforcement is extended to grouped type files, decide whether to keep the current grouped `types/` structure or split types further.
  - If AGENTS file-size enforcement is applied to tests next, break up `backend/tests/test_crossplot.py` without changing the current 25-test coverage.

Warnings:
  - Use `PATH=/opt/homebrew/Caskroom/miniforge/base/bin:$PATH python -m pytest ...` in this environment; the default shell `python` does not provide the verified pytest path.
  - `app_logs3.txt` was left untouched.
  - Test results: `backend/tests/test_crossplot.py` = 25 passed, full backend suite = 77 passed, `npm run typecheck --silent` = clean.
