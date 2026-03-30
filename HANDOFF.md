Last agent: Antigravity (Codex continuation)

Completed:

## CrossplotEngine.ts Viewport Synchronization Fix (CRITICAL)

### Issue
Crossplot received data but points were not rendering visually. All points appeared stacked at position (0, 0).

### Root Cause
During the viewport delegation refactor, `CrossplotEngine.viewport` was not being synchronized with `viewportHelper.viewport`.

When viewport operations were delegated to `viewportHelper`:
- `fitToData()` → `viewportHelper.fitToData()` ✅
- `resetViewport()` → `viewportHelper.resetViewport()` ✅  
- `applyConfigAxisOverrides()` → `viewportHelper.applyConfigAxisOverrides()` ✅
- `zoom()` → `viewportHelper.zoom()` ✅
- `pan()` → `viewportHelper.pan()` ✅

The `viewportHelper.viewport` was updated correctly, but `CrossplotEngine.viewport` remained `null`.

All rendering methods (`xToPixel()`, `yToPixel()`, `drawGrid()`, etc.) checked `this.viewport` directly:
```typescript
if (!this.viewport || !this.config) {
    return 0;
}
```

This caused all coordinate conversions to return 0, rendering all points at position (0,0).

### Fix Applied
Added synchronization after each delegation call:
1. `fitToData()` → `this.viewport = this.viewportHelper.viewport;`
2. `resetViewport()` → `this.viewport = this.viewportHelper.viewport;`
3. `applyConfigAxisOverrides()` → `this.viewport = this.viewportHelper.viewport;`
4. `zoom()` → `this.viewport = this.viewportHelper.viewport;`
5. `pan()` → `this.viewport = this.viewportHelper.viewport;`

---

## File Audit Cleanup

### Phase 1: Delete Obsolete Split Files
- **Deleted**: `backend/tests/test_crossplot.py` (726 lines, 25 tests)
- **Replaced by**: 3 split files with same 25 tests
  - `test_crossplot_data.py` (10 tests)
  - `test_crossplot_filters.py` (6 tests)
  - `test_crossplot_trendlines.py` (9 tests)
- **Verification**: 77 backend tests pass, TypeScript compiles

### Files That Cannot Be Deleted (Still Imported)
These need rewrite before deletion:
- `src/main/main.ts` (314 lines) - package.json "main" points to it
- `src/renderer/App.tsx` (309 lines) - entry point for renderer
- `backend/api/loading.py` (522 lines) - main.py imports it
- `backend/database/schema.py` (602 lines) - services import it

### Files Safe to Refactor
- All P0 canvas files (CrossplotEngine, CurveTrack, CanvasEngine)
- Backend API routes (curves.py, canvases.py, projects.py)

---

## Test Results
- ✅ **77 backend tests passing**
- ✅ **TypeScript compilation clean**
- ✅ **Crossplot rendering fixed**

## Remaining File Length Violations

| File | Lines | Over 80 | Priority |
|------|-------|---------|----------|
| CrossplotEngine.ts | 1400 | +1320 | 🔴 P0 |
| WellCanvasView.tsx | 959 | +879 | 🔴 P0 |
| CurveTrack.ts | 731 | +651 | 🔴 P0 |
| CanvasEngine.ts | 619 | +539 | 🔴 P0 |
| ProjectBrowser.tsx | 566 | +486 | 🟠 P1 |
| curves.py | 442 | +362 | 🟠 P1 |
| loading.py | 522 | +442 | 🟠 P1 |
| schema.py | 602 | +522 | 🟠 P1 |

## Next Steps
1. Continue P0 refactoring: CrossplotEngine.ts (extract more to utilities)
2. Rewrite main.ts/App.tsx to use split files, then delete old versions
3. Rewrite loading.py/schema.py to use split files, then delete old versions

## Key Rules Enforced
1. **Never call useXxxStore() without selector** — ESLint enforces this
2. **Never define components inside other components** — causes unmount during drag
3. **Maximum 80 lines per file** — non-negotiable per AGENTS.md
4. **Maximum 20 lines per route function** — backend architecture rule
5. **Run before every commit:** `npm run typecheck && npm run lint && npm run test`
