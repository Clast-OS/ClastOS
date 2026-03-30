# CrossplotEngine Refactoring Plan

## Objective
Refactor `CrossplotEngine.ts` (1243 lines) to comply with AGENTS.md 80-line rule WITHOUT breaking crossplot functionality.

## Problem Statement

Previous attempts to delegate coordinate conversion and axis drawing broke point rendering:
- `xToPixel()` delegation → points don't render
- `yToPixel()` delegation → points don't render
- `drawAxes()` delegation → works but coordinate issue affects other methods

**Root Cause**: Utility functions in `crossplotCoords.ts` have subtle differences from inline implementations.

## Architecture Decision

**Decision**: CrossplotEngine is a Pixi.js canvas rendering engine with tight internal state coupling. Not all methods can be extracted to utilities without breaking functionality.

**Strategy**: Instead of extracting to utilities, we'll use the **"partial class" pattern** (multiple files contributing methods to one class) which TypeScript supports through module augmentation OR simply organize the code into logical sections within the main file with clear comments.

## Phase 1: Stabilize & Verify Working State

### Step 1.1: Revert Coordinate Delegation
Revert xToPixel/yToPixel to original inline implementations. These methods are tightly coupled to the class state and cannot be safely extracted.

### Step 1.2: Revert drawAxes if needed
If drawAxes delegation also causes issues, revert it. Keep the utility file but don't use it from CrossplotEngine.

### Step 1.3: Verify Points Render
Run the crossplot and confirm points render correctly.

## Phase 2: Organizational Refactor (No Functional Changes)

### Step 2.1: Add Section Dividers
Organize CrossplotEngine.ts into clearly labeled sections:

```typescript
// ============================================================================
// SECTION 1: CONSTRUCTOR & INITIALIZATION (~100 lines)
// ============================================================================

// ============================================================================
// SECTION 2: PUBLIC API (~100 lines)
// ============================================================================

// ============================================================================
// SECTION 3: PIXI.JS GRAPHICS OBJECTS (~50 lines)
// ============================================================================

// ============================================================================
// SECTION 4: VIEWPORT & ZOOM/PAN (~100 lines)
// ============================================================================

// ============================================================================
// SECTION 5: DATA PROCESSING (~100 lines)
// ============================================================================

// ============================================================================
// SECTION 6: RENDERING - AXES (~80 lines)
// ============================================================================

// ============================================================================
// SECTION 7: RENDERING - POINTS (~150 lines)
// ============================================================================

// ============================================================================
// SECTION 8: RENDERING - TRENDLINES & MINERALS (~80 lines)
// ============================================================================

// ============================================================================
// SECTION 9: RENDERING - HISTOGRAMS (~80 lines)
// ============================================================================

// ============================================================================
// SECTION 10: SELECTION TOOLS (~150 lines)
// ============================================================================

// ============================================================================
// SECTION 11: INTERACTION HANDLERS (~150 lines)
// ============================================================================

// ============================================================================
// SECTION 12: UTILITY METHODS (~100 lines)
// ============================================================================
```

### Step 2.2: Extract Helper Classes (Safe Ones Only)
Based on previous delegation work, these are safe to extract:

1. **CrossplotViewport** (already exists, 134 lines) - handles zoom/pan/fitToData
2. **CrossplotInteraction** (already exists, 150 lines) - handles pointer/keyboard events

### Step 2.3: Create New Helper Classes for Rendering

Create `CrossplotRenderer.ts` - handles all rendering methods that don't need class state:

```typescript
// This file contains PURE rendering functions that take all deps as parameters
export function renderAxisLabels(axisGraphics: PIXI.Graphics, viewport: ViewportRange, config: CrossplotConfig, plotBounds: PlotBounds): void {
    // ... all axis label rendering logic
}
```

**BUT**: The issue is that coordinate functions (`xToPixel`, `yToPixel`) are needed by multiple renderers. Keep them inline but document them clearly.

## Phase 3: Extract Additional Helpers

### Step 3.1: Create CrossplotDataManager.ts
Handle data processing that doesn't need Pixi.js state:
- `processData()` - filter points, build color maps
- `buildSpritePool()` - manage sprite recycling
- `evaluateFilters()` - apply local filters

### Step 3.2: Create CrossplotSelectionManager.ts
Handle selection state and tools:
- `applyBoxSelection()` - rectangle selection
- `applyBrushSelection()` - circular brush
- `applyPolygonSelection()` - polygon lasso
- `renderSelectionPreview()` - draw selection UI

## Target: File Size Reduction

| Phase | Action | Lines Reduced |
|-------|--------|---------------|
| Phase 1 | Revert coordinate delegation | +28 (back to 1271) |
| Phase 2 | Section organization | 0 (no reduction, better organization) |
| Phase 3 | Extract DataManager | ~150 |
| Phase 3 | Extract SelectionManager | ~150 |
| Phase 3 | Extract more utilities | ~100 |
| **Total** | | **~400 lines removed** |

**Target: CrossplotEngine.ts → ~870 lines**

Still exceeds 80-line rule but much more manageable. Canvas engines may need variance per AGENTS.md.

## Implementation Order

1. **Revert coordinate changes** first (restore functionality)
2. **Verify crossplot works** with test data
3. **Add section dividers** (no logic changes)
4. **Create CrossplotDataManager.ts** and migrate methods
5. **Create CrossplotSelectionManager.ts** and migrate methods
6. **Test after each migration**
7. **Commit at stable points**

## Risk Mitigation

- **Backup before each phase**: `git stash`
- **Test after each change**: Open crossplot, verify points render
- **Incremental**: Don't make multiple changes before testing
- **Document**: Add comments explaining why certain methods can't be extracted

## Files to Create/Modify

1. `src/renderer/features/canvas-engine/CrossplotEngine.ts` - main class (will shrink)
2. `src/renderer/features/canvas-engine/CrossplotDataManager.ts` - NEW (data processing)
3. `src/renderer/features/canvas-engine/CrossplotSelectionManager.ts` - NEW (selection handling)
4. `src/renderer/features/canvas-engine/crossplotCoords.ts` - keep but don't force CrossplotEngine to use it
5. `src/renderer/features/canvas-engine/crossplotAxisRenderer.ts` - keep but don't force CrossplotEngine to use it

## Success Criteria

- ✅ Crossplot points render correctly
- ✅ TypeScript compiles without errors
- ✅ Backend tests pass
- ✅ CrossplotEngine.ts reduced to ~870 lines (from 1243)
- ✅ Code is organized into clear sections
- ✅ No functionality regression