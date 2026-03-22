# Crossplot AGENTS.md Audit

Date: 2026-03-22
Scope:
- `src/renderer/features/crossplot/`
- `backend/api/crossplot.py`
- `backend/petrophysics/equations/` (crossplot trendline modules)
- `backend/tests/test_crossplot.py`

Test summary:
- `backend/tests/test_crossplot.py` exists: yes
- Original 24 spec tests present: yes
- Extra tests present: `test_resolve_curve_empty_term`
- Missing spec tests: none
- Scoped pytest run: `25 passed, 0 failed`
- Full backend pytest run: `77 passed, 0 failed`
- `npm run typecheck --silent`: clean
- `canvasStore` / Well Canvas rendering leakage found in crossplot feature: no
- Note: the shell's default `python` resolves to a system interpreter without `pytest`; audit verification used `PATH=/opt/homebrew/Caskroom/miniforge/base/bin:$PATH python -m pytest ...`

## File Reports

File: src/renderer/features/crossplot/types.ts
Lines: 196
Violations:
- File Size at line 1: File is 196 lines; AGENTS caps files at 80 lines.
- Exports at line 1: File exports many interfaces/types instead of exactly one thing.
Clean: no

File: src/renderer/features/crossplot/crossplotStore.ts
Lines: 424
Violations:
- File Size at line 1: File is 424 lines; AGENTS caps files at 80 lines.
Clean: no

File: src/renderer/features/crossplot/trendlines/index.ts
Lines: 0
Violations:
- Exports at line 1: File is empty and exports nothing.
- Registry Pattern at line 1: Trendline registry is not implemented; available trendlines are hardcoded in `TrendlinesPanel.tsx`.
Clean: no

File: src/renderer/features/crossplot/templates/index.ts
Lines: 0
Violations:
- Exports at line 1: File is empty and exports nothing.
- Registry Pattern at line 1: Template registry is not implemented in the frontend templates folder.
Clean: no

File: src/renderer/features/crossplot/filters/index.ts
Lines: 0
Violations:
- Exports at line 1: File is empty and exports nothing.
Clean: no

File: src/renderer/features/crossplot/themes/dark.ts
Lines: 27
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/themes/deuteranopia.ts
Lines: 27
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/themes/north_sea.ts
Lines: 27
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/TabBar.tsx
Lines: 76
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/CurveSearchSelect.tsx
Lines: 135
Violations:
- File Size at line 1: File is 135 lines; AGENTS caps files at 80 lines.
- Exports at line 5: File exports `ResolveCurveMatch` and `CurveSearchSelect`.
Clean: no

File: src/renderer/features/crossplot/components/LeftPanel.tsx
Lines: 18
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/BottomBar.tsx
Lines: 78
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/RightPanel.tsx
Lines: 18
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/PlotCanvas.tsx
Lines: 386
Violations:
- File Size at line 1: File is 386 lines; AGENTS caps files at 80 lines.
Clean: no

File: src/renderer/features/crossplot/components/ThemeSwitcher.tsx
Lines: 19
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/CrossplotArea.tsx
Lines: 73
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/FiltersPanel.tsx
Lines: 200
Violations:
- File Size at line 1: File is 200 lines; AGENTS caps files at 80 lines.
Clean: no

File: src/renderer/features/crossplot/components/panels/AxesPanel.tsx
Lines: 153
Violations:
- File Size at line 1: File is 153 lines; AGENTS caps files at 80 lines.
Clean: no

File: src/renderer/features/crossplot/components/panels/TrendlinesPanel.tsx
Lines: 258
Violations:
- File Size at line 1: File is 258 lines; AGENTS caps files at 80 lines.
- Registry Pattern at line 15: `TRENDLINE_COLORS` hardcodes trendline definitions instead of reading registry metadata from `trendlines/`.
- Registry Pattern at line 54: `handleAddTrendline` branches on hardcoded trendline IDs and payload rules instead of a registry object.
- Registry Pattern at line 178: Trendline menu options are hardcoded in JSX instead of discovered from registry files.
Clean: no

File: src/renderer/features/crossplot/components/panels/DisplayPanel.tsx
Lines: 159
Violations:
- File Size at line 1: File is 159 lines; AGENTS caps files at 80 lines.
Clean: no

File: src/renderer/features/crossplot/components/panels/ReferenceLinesPanel.tsx
Lines: 34
Violations:
- Registry Pattern at line 22: Mineral line names/colors are hardcoded in the panel instead of sourced from template metadata.
Clean: no

File: src/renderer/features/crossplot/components/panels/PanelSection.tsx
Lines: 27
Violations:
- None
Clean: yes

File: src/renderer/features/crossplot/components/panels/DatasetPanel.tsx
Lines: 174
Violations:
- File Size at line 1: File is 174 lines; AGENTS caps files at 80 lines.
Clean: no

File: backend/api/crossplot.py
Lines: 1343
Violations:
- File Size at line 1: File is 1343 lines; AGENTS caps files at 80 lines.
- Three-Layer Architecture at line 11: API layer imports and uses `numpy`; AGENTS requires computation to live in `backend/petrophysics/`.
- Three-Layer Architecture at line 107: Direct SQL/query-building helpers live in the API layer instead of `backend/services/`.
- Three-Layer Architecture at line 614: `get_crossplot_data` spans 171 lines and performs SQL execution plus numpy transforms inside the route.
- Three-Layer Architecture at line 786: `get_crossplot_mineral_lines` spans 66 lines and performs DB/template resolution inside the route.
- Three-Layer Architecture at line 853: `resolve_curve` spans 88 lines and performs SQL inside the route.
- Three-Layer Architecture at line 942: `trendline_classical` spans 163 lines and performs SQL and numerical computation inside the route.
- Three-Layer Architecture at line 1105: `trendline_ml` spans 239 lines and performs SQL, model fitting, and workflow persistence inside the route.
Clean: no

File: backend/petrophysics/equations/__init__.py
Lines: 42
Violations:
- None
Clean: yes

File: backend/petrophysics/equations/linear.py
Lines: 31
Violations:
- Registry Pattern at line 30: Module defines `evaluate()` in addition to the required `EQUATION` object plus `compute()`.
Clean: no

File: backend/petrophysics/equations/polynomial.py
Lines: 43
Violations:
- Registry Pattern at line 42: Module defines `evaluate()` in addition to the required `EQUATION` object plus `compute()`.
Clean: no

File: backend/petrophysics/equations/power_law.py
Lines: 36
Violations:
- Registry Pattern at line 35: Module defines `evaluate()` in addition to the required `EQUATION` object plus `compute()`.
Clean: no

File: backend/petrophysics/equations/exponential.py
Lines: 34
Violations:
- Registry Pattern at line 33: Module defines `evaluate()` in addition to the required `EQUATION` object plus `compute()`.
Clean: no

File: backend/petrophysics/equations/logarithmic.py
Lines: 32
Violations:
- Registry Pattern at line 31: Module defines `evaluate()` in addition to the required `EQUATION` object plus `compute()`.
Clean: no

File: backend/petrophysics/equations/pickett.py
Lines: 39
Violations:
- Registry Pattern at line 37: Module defines `evaluate()` in addition to the required `EQUATION` object plus `compute()`.
Clean: no

File: backend/tests/test_crossplot.py
Lines: 722
Violations:
- File Size at line 1: File is 722 lines; AGENTS caps files at 80 lines.
Clean: no

## Verification

Scoped pytest command:
```bash
cd backend && PATH=/opt/homebrew/Caskroom/miniforge/base/bin:$PATH python -m pytest tests/test_crossplot.py -v
```

Result:
- Passed: 25
- Failed: 0

Typecheck command:
```bash
npm run typecheck --silent
```

Result:
- Clean

Full backend command:
```bash
cd backend && PATH=/opt/homebrew/Caskroom/miniforge/base/bin:$PATH python -m pytest tests/ -v -q
```

Result:
- Passed: 77
- Failed: 0

## Fix Status

Priority 1 fixed in this audit pass:
- Removed untyped `any` usage from audited crossplot TypeScript files.
- Added missing Python type hints in `backend/tests/test_crossplot.py`, `backend/petrophysics/equations/__init__.py`, and `backend/api/crossplot.py`.
- Added explicit try/except wrapping around helper DB functions in `backend/api/crossplot.py`.
- Reduced `src/renderer/features/crossplot/components/BottomBar.tsx` under the 80-line cap.

Priority 1 still open:
- `backend/api/crossplot.py` remains a fat API module with SQL/numpy/model logic in the API layer.
- Multiple audited files still exceed the 80-line limit and require structural splitting.

Priority 2 fixed in this audit pass:
- None

Priority 2 logged as tech debt:
- Frontend trendline/template registries are not implemented.
- `CurveSearchSelect.tsx` and `types.ts` still violate the single-export rule.
- Backend trendline equation modules expose `evaluate()` in addition to `EQUATION` + `compute()`.

Priority 3 logged as tech debt:
- Large crossplot UI/store files requiring non-trivial refactors to satisfy the 80-line rule.
