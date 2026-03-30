# CrossplotEngine Delegation Refactoring Plan

## Objective
Refactor `CrossplotEngine.ts` (~1500 lines) to use delegation pattern with existing helper classes:
- `CrossplotViewport.ts` (111 lines) - viewport/zoom/pan
- `CrossplotInteraction.ts` (150 lines) - pointer/keyboard events

## Current Architecture Problem

```
CrossplotEngine.ts (1500 lines)
├── Internal viewport state (this.viewport, this.plotBounds)
├── Internal interaction state (this.activeTool, this.brushRadius, etc.)
├── 50+ methods including:
│   ├── zoom(), pan(), fitToData() - duplicates CrossplotViewport
│   ├── handlePointerDown/Up/Move/Wheel/KeyDown() - duplicates CrossplotInteraction
│   └── drawAxes(), drawPoints(), drawMineralLines(), etc. - rendering (keep)
```

## Target Architecture

```
CrossplotEngine.ts (~500 lines after refactor)
├── Private helpers:
│   ├── viewport: CrossplotViewport (delegates zoom/pan/fitToData)
│   └── interaction: CrossplotInteraction (delegates event handling)
├── Keeps (rendering - can't easily delegate due to Pixi.js state):
│   ├── drawAxes(), drawPoints(), drawMineralLines(), drawTrendlines()
│   ├── drawHistograms(), renderSelection()
│   └── createShapeTexture(), getContainer(), ensureTexture()
└── Public API (orchestration only):
    ├── setData(), refreshPoints(), resize(), render()
    └── fitToData(), resetFit(), setTool(), setSelectionColor()
```

## Phase 1: Make CrossplotViewport Delegatable

**Problem**: `CrossplotViewport` stores state internally (container, config, plotBounds)

**Solution**: Make these injectable and expose getters for state

```typescript
// Current - stores state internally
export class CrossplotViewport {
    private container: HTMLDivElement;
    public plotBounds!: PlotBounds;
    public config: CrossplotConfig | null = null;
    public viewport: ViewportRange | null = null;
}

// Target - accepts dependencies, exposes state
export class CrossplotViewport {
    constructor(
        private config: CrossplotConfig | null,
        private plotBounds: PlotBounds
    ) {}
    
    getViewport(): ViewportRange | null { return this.viewport; }
    getPlotBounds(): PlotBounds { return this.plotBounds; }
    // ... methods remain same
}
```

**Changes needed**:
1. Remove `container` dependency (not needed if plotBounds passed in)
2. Accept `config` and `plotBounds` via constructor
3. Add getter methods for `viewport` and `plotBounds`

## Phase 2: Make CrossplotInteraction Work with CrossplotEngine

**Already working**: `CrossplotInteractionCallbacks` interface matches CrossplotEngine methods

**Verification**: Need to ensure these methods exist in CrossplotEngine:
- [x] `zoom(factor, cx, cy)` 
- [x] `pan(dx, dy)`
- [x] `applyBoxSelection(start, end)`
- [x] `applyBrushSelection(pos)`
- [x] `applyPolygonSelection(vertices)`
- [x] `resetFit()`
- [x] `drawSelectionRect(start, end)`
- [x] `drawPolygonPreview(cursor?)`
- [x] `drawBrushCursor(pos)`
- [x] `clearSelectionPreview()` ← Need to add
- [x] `clearSelection()`
- [x] `onToolChange?(tool)`
- [x] `onSelectionChange?(ids)`

**Changes needed**:
1. Add `clearSelectionPreview()` method to CrossplotEngine
2. Pass `app.view` and `container` to `setup()`

## Phase 3: Refactor CrossplotEngine

### Step 3.1: Add private helper instances

```typescript
export class CrossplotEngine {
    // ... existing Pixi.js state (keep)
    
    // NEW: Delegation helpers
    private viewport: CrossplotViewport;
    private interaction: CrossplotInteraction;
    
    constructor(...) {
        // ... existing Pixi.js initialization
        
        // NEW: Initialize helpers
        this.viewport = new CrossplotViewport(null, this.plotBounds);
        this.interaction = new CrossplotInteraction({
            zoom: (f, cx, cy) => this.viewport.zoom(f, cx, cy),
            pan: (dx, dy) => this.viewport.pan(dx, dy),
            // ... other callbacks
        });
        this.interaction.setup(this.app.view as HTMLCanvasElement, this.container);
    }
}
```

### Step 3.2: Replace internal methods with delegation

**Methods to REMOVE** (delegate to CrossplotViewport):
- `zoom()` → `this.viewport.zoom()`
- `pan()` → `this.viewport.pan()`
- `fitToData()` → `this.viewport.fitToData()`
- `resetViewport()` → `this.viewport.resetViewport()`
- `applyConfigAxisOverrides()` → `this.viewport.applyConfigAxisOverrides()`

**Methods to REMOVE** (delegate to CrossplotInteraction):
- `handlePointerDown()` → handled by interaction.setup()
- `handlePointerUp()` → handled by interaction.setup()
- `handlePointerMove()` → handled by interaction.setup()
- `handlePointerLeave()` → handled by interaction.setup()
- `handleWheel()` → handled by interaction.setup()
- `handleDoubleClick()` → handled by interaction.setup()
- `handleKeyDown()` → handled by interaction.setup()
- `setTool()` → `this.interaction.setTool()`

**Methods to KEEP** (rendering - Pixi.js state):
- `render()` - main orchestration
- `drawAxes()` - needs axisGraphics
- `drawPoints()` - needs spritePool, wellContainers
- `drawMineralLines()` - needs mineralGraphics
- `drawTrendlines()` - needs trendlineGraphics
- `drawHistograms()` - needs histXGraphics, histYGraphics
- `renderSelection()` - needs selectionGraphics
- `createShapeTexture()` - needs app.renderer
- `getContainer()` - needs wellContainers

### Step 3.3: Update public API

```typescript
// Current
public setTool(tool: CrossplotSelectionTool): void {
    // ... 20 lines of logic
}

// Refactored  
public setTool(tool: CrossplotSelectionTool): void {
    this.interaction.setTool(tool, this.app.view as HTMLCanvasElement);
    this.options.onToolChange?.(tool);
}
```

## Implementation Order

1. **Modify CrossplotViewport** to accept config/plotBounds via constructor
2. **Add clearSelectionPreview()** method to CrossplotEngine
3. **Add helper instances** to CrossplotEngine constructor
4. **Delegate viewport methods** (zoom, pan, fitToData, resetViewport)
5. **Delegate interaction methods** (setTool)  
6. **Remove event handlers** that are now handled by CrossplotInteraction
7. **Test** - ensure all functionality still works

## Risk Mitigation

- **Backup first**: Commit before starting refactor
- **Incremental**: Test after each method delegation
- **Typecheck**: Run after each change
- **Visual test**: Open crossplot and verify interaction works

## Files to Modify

1. `src/renderer/features/canvas-engine/CrossplotViewport.ts` - make delegatable
2. `src/renderer/features/canvas-engine/CrossplotEngine.ts` - add delegation
3. `src/renderer/features/canvas-engine/index.ts` - update exports if needed

## Target Size Reduction

| Before | After |
|--------|-------|
| ~1500 lines | ~500 lines (main class) |
| | +111 lines (CrossplotViewport - unchanged) |
| | +150 lines (CrossplotInteraction - unchanged) |
| | **Total: ~760 lines** (vs 1500, -49%) |

Still exceeds 80-line rule but much more manageable. Canvas rendering engines may warrant variance due to Pixi.js state requirements.