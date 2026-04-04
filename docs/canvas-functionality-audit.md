# Canvas Functionality Audit: Original vs Current State

**Date:** 2026-04-04
**Purpose:** Identify broken/missing functionality after file splitting refactoring
**Scope:** CanvasEngine, CurveTrack, CanvasTabBar, canvasStore, WellCanvasView

---

## 📊 Summary Statistics

| Metric | Original (Mar 15) | Current (Apr 4) | Status |
|--------|-------------------|-----------------|--------|
| **CanvasEngine** | 471 lines (1 file) | 70 lines + ~20 modules | ⚠️ Split |
| **CurveTrack** | 895 lines (1 file) | 79 lines + ~15 modules | ⚠️ Split |
| **CanvasTabBar** | 156 lines (1 file) | ? | ❓ Unknown |
| **canvasStore** | 1,126 lines (1 file) | 42 lines + ~15 slices | ⚠️ Split |
| **WellCanvasView** | 2,119 lines (1 file) | 115 lines + ~10 hooks | ⚠️ Split |
| **Total Files** | 5 files | 266+ files | ⚠️ Fragmented |

---

## 🎨 1. CanvasEngine — Functionality Audit

### **Original Features (471 lines, single file)**

| Feature | Original Implementation | Current Status | Working? |
|---------|------------------------|----------------|----------|
| **Pixi.js Initialization** | `new PIXI.Application()` in constructor | Split to `CanvasEngineSetup.ts` | ❓ Needs verification |
| **DepthTrack rendering** | `this.depthTrack.render()` in render loop | Split to `renderDepthTrack.ts` | ❓ Needs verification |
| **CurveTrack management** | `this.curveTracks` Map | Split to multiple files | ❓ Needs verification |
| **Crosshair** | `this.crosshair` Graphics object | Split to `canvasHandleMouseMove.ts` | ❓ Needs verification |
| **Dirty flag rendering** | `this.isDirty` + ticker | Split to `CanvasEngineCore.ts` | ❓ Needs verification |
| **Resize observer** | `new ResizeObserver()` | Split to `setupResizeObserver.ts` | ❓ Needs verification |
| **Mouse wheel zoom** | `onWheel()` with Cmd/Ctrl detection | Split to `canvasHandleWheel.ts` | ❓ Needs verification |
| **Mouse move crosshair** | `onMouseMove()` with depth calculation | Split to `canvasHandleMouseMove.ts` | ❓ Needs verification |
| **Pointer down selection** | `onPointerDown()` with hit testing | Split to `canvasHandlePointerDown.ts` | ❓ Needs verification |
| **Mouse leave cleanup** | `onMouseLeave()` clears crosshair | Split to `canvasHandleMouseLeave.ts` | ❓ Needs verification |
| **getTrackAtX()** | Find track by x coordinate | Split to `findTrackAtX.ts` | ❓ Needs verification |
| **getDropTargetAtX()** | Complex drop target resolution | Split to `resolveDropTarget.ts` | ❓ Needs verification |
| **rebuildTracks()** | Reconstruct tracks from document | Split to `CanvasEngineSetup.ts` | ❓ Needs verification |
| **render()** | Render depth + all curve tracks | Split to `CanvasRenderer.ts` | ❓ Needs verification |
| **setCanvas()** | Set document + data + viewport | Split to `CanvasEngineState.ts` | ❓ Needs verification |
| **setDirty()** | Mark for re-render | Split to `CanvasEngineCore.ts` | ❓ Needs verification |
| **destroy()** | Cleanup PIXI app | Split to `CanvasEngineCore.ts` | ❓ Needs verification |
| **getView()** | Return canvas element | Split to `CanvasEngineCore.ts` | ❓ Needs verification |
| **setRenderingEnabled()** | Toggle rendering | Split to `CanvasEngineHelpers.ts` | ❓ Needs verification |
| **setCrosshairEnabled()** | Toggle crosshair | Split to `CanvasEngineHelpers.ts` | ❓ Needs verification |
| **getPrimaryViewport()** | Calculate viewport from first panel | Split to `computePrimaryViewport.ts` | ❓ Needs verification |

### **Action Required:**
- [ ] Verify all 21 features work after split
- [ ] Fix any broken imports/references
- [ ] Test Pixi.js initialization
- [ ] Test rendering loop
- [ ] Test interaction handlers

---

## 📈 2. CurveTrack — Functionality Audit

### **Original Features (895 lines, single file)**

| Feature | Original Implementation | Current Status | Working? |
|---------|------------------------|----------------|----------|
| **Curve line rendering** | `graphics.lineStyle()` + `moveTo/lineTo` | Split to `curveTrackRenderCurve.ts` | ❓ Needs verification |
| **Curve headers** | Name, unit, min/max, live value | Split to `curveTrackRenderHeader.ts` | ❓ Needs verification |
| **Grid lines** | Horizontal depth-based grid | Split to `curveTrackRenderGrid.ts` | ❓ Needs verification |
| **Scale rendering** | Linear/log scale conversion | Split to `curveTrackRenderCurve.ts` | ❓ Needs verification |
| **Hit testing** | `hitTest()` find nearest curve | Split to `curveTrackHitTest.ts` | ❓ Needs verification |
| **Header templates** | Classic/compact layouts | Split to `headerTemplates.ts` | ❓ Needs verification |
| **Live value display** | Show value at cursor depth | Split to `curveTrackRenderHeader.ts` | ❓ Needs verification |
| **Color-coded labels** | Per-curve colors | Split to `curveTrackRenderHeader.ts` | ❓ Needs verification |
| **Scale line** | Visual scale indicator | Split to `curveTrackRenderHeader.ts` | ❓ Needs verification |
| **Boundary fill (left)** | Fill to left edge | Split to `renderBoundaryFill.ts` | ❓ Needs verification |
| **Boundary fill (right)** | Fill to right edge | Split to `renderBoundaryFill.ts` | ❓ Needs verification |
| **Between-curve fill** | Fill between two curves with crossover | Split to `renderBetweenFill.ts` | ❓ Needs verification |
| **Reference/baseline fill** | Fill to reference line | Split to `renderBoundaryFill.ts` | ❓ Needs verification |
| **Crossover detection** | Interpolate crossover points | Split to `renderBetweenFill.ts` | ❓ Needs verification |
| **Positive/negative colors** | Split fill by sign | Split to `renderBetweenFill.ts` | ❓ Needs verification |
| **Binary search** | Find nearest depth | Split to `viewportUtils/findNearestDepth.ts` | ❓ Needs verification |
| **Linear interpolation** | Interpolate values | Split to `curveTrackUtils/interpolateValueAtDepth.ts` | ❓ Needs verification |
| **Invalid sample detection** | Handle null/NaN values | Split to `curveTrackUtils/isInvalidSample.ts` | ❓ Needs verification |
| **Track borders** | Right edge border | Split to `curveTrackRenderGrid.ts` | ❓ Needs verification |
| **Selection highlight** | Blue border for selected track | Split to `curveTrackRenderGrid.ts` | ❓ Needs verification |
| **Graphics cleanup** | Remove unused graphics | Split to `curveTrackRenderCurve.ts` | ❓ Needs verification |

### **Action Required:**
- [ ] Verify all 21 features work after split
- [ ] Test curve line rendering
- [ ] Test fill rendering (boundary + between)
- [ ] Test header rendering
- [ ] Test hit testing
- [ ] Test grid rendering

---

## 🎛️ 3. CanvasTabBar — Functionality Audit

### **Original Features (156 lines, single file)**

| Feature | Original Implementation | Current Status | Working? |
|---------|------------------------|----------------|----------|
| **Tab display** | Show all canvases as tabs | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Tab selection** | Click to activate canvas | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Tab creation** | "+ New Canvas" button | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Tab deletion** | "x" button on each tab | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Tab renaming** | Double-click to edit name | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Tab reordering** | Drag-and-drop tabs | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Save indicators** | "Saved" / "Saving" labels | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Save button** | Context menu save option | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Context menu** | Right-click menu | Split to `CanvasTabBar.tsx` | ❓ Needs verification |
| **Outside click dismissal** | Close menu on outside click | Split to `CanvasTabBar.tsx` | ❓ Needs verification |

### **Action Required:**
- [ ] Verify all 10 features work
- [ ] Test tab creation
- [ ] Test tab renaming
- [ ] Test tab reordering
- [ ] Test save indicators

---

## 📦 4. canvasStore — Functionality Audit

### **Original Features (1,126 lines, single file)**

| Feature | Original Implementation | Current Status | Working? |
|---------|------------------------|----------------|----------|
| **Canvases list** | `canvases: CanvasDocument[]` | Split to `canvasDocumentSlice.ts` | ❓ Needs verification |
| **Active canvas** | `activeCanvasId: string \| null` | Split to `canvasSelectionSlice.ts` | ❓ Needs verification |
| **Active well** | `activeWellId/Name` | Split to `canvasSelectionSlice.ts` | ❓ Needs verification |
| **Selection state** | Track/curve selection | Split to `canvasSelectionSlice.ts` | ❓ Needs verification |
| **Inspector state** | Properties panel content | Split to `canvasInspectorSlice.ts` | ❓ Needs verification |
| **Cursor depth** | `cursorDepth: number \| null` | Split to `canvasViewportSlice.ts` | ❓ Needs verification |
| **Crosshair toggle** | Enable/disable crosshair | Split to `canvasViewportSlice.ts` | ❓ Needs verification |
| **Linked selection** | Cross-canvas selection sync | Split to `canvasSelectionSlice.ts` | ❓ Needs verification |
| **Save status** | Per-canvas save indicators | Split to `canvasPersistenceSlice.ts` | ❓ Needs verification |
| **createCanvas()** | Create empty canvas | Split to `canvasDocumentSlice.ts` | ❓ Needs verification |
| **createCanvasFromTemplate()** | Create from template | Split to `canvasTemplateSlice.ts` | ❓ Needs verification |
| **deleteCanvas()** | Remove canvas | Split to `canvasDocumentSlice.ts` | ❓ Needs verification |
| **renameCanvas()** | Rename canvas | Split to `canvasDocumentSlice.ts` | ❓ Needs verification |
| **reorderCanvases()** | Reorder tabs | Split to `canvasDocumentSlice.ts` | ❓ Needs verification |
| **setActiveCanvas()** | Switch active canvas | Split to `canvasSelectionSlice.ts` | ❓ Needs verification |
| **setActiveWell()** | Set well context | Split to `canvasSelectionSlice.ts` | ❓ Needs verification |
| **addTrack()** | Add track to panel | Split to `canvasTrackSlice.ts` | ❓ Needs verification |
| **removeTrack()** | Remove track from panel | Split to `canvasTrackSlice.ts` | ❓ Needs verification |
| **reorderTrack()** | Reorder tracks in panel | Split to `canvasTrackSlice.ts` | ❓ Needs verification |
| **updateTrackProperties()** | Update track settings | Split to `canvasTrackSlice.ts` | ❓ Needs verification |
| **addCurveToTrack()** | Add curve to track | Split to `canvasTrackSlice.ts` | ❓ Needs verification |
| **removeCurveFromTrack()** | Remove curve from track | Split to `canvasTrackSlice.ts` | ❓ Needs verification |
| **updateCurveProperties()** | Update curve settings | Split to `canvasTrackSlice.ts` | ❓ Needs verification |
| **updatePanelViewport()** | Update panel depth range | Split to `canvasViewportSlice.ts` | ❓ Needs verification |
| **selectCurve()** | Select curve (single/additive) | Split to `canvasSelectionSlice.ts` | ❓ Needs verification |
| **selectTrack()** | Select track | Split to `canvasSelectionSlice.ts` | ❓ Needs verification |
| **inspectProjectCurve()** | Show curve in inspector | Split to `canvasInspectorSlice.ts` | ❓ Needs verification |
| **inspectProjectDataset()** | Show dataset in inspector | Split to `canvasInspectorSlice.ts` | ❓ Needs verification |
| **inspectProjectWell()** | Show well in inspector | Split to `canvasInspectorSlice.ts` | ❓ Needs verification |
| **clearInspector()** | Clear inspector | Split to `canvasInspectorSlice.ts` | ❓ Needs verification |
| **openPropertiesPanel()** | Show panel | Split to `canvasInspectorSlice.ts` | ❓ Needs verification |
| **closePropertiesPanel()** | Hide panel | Split to `canvasInspectorSlice.ts` | ❓ Needs verification |
| **togglePropertiesPanel()** | Toggle visibility | Split to `canvasInspectorSlice.ts` | ❓ Needs verification |
| **saveCanvasesToDB()** | Save to backend | Split to `canvasPersistenceSlice.ts` | ❓ Needs verification |
| **loadCanvasesFromDB()** | Load from backend | Split to `canvasPersistenceSlice.ts` | ❓ Needs verification |
| **openWellCanvasForWell()** | Create canvas for well | Split to `canvasDocumentSlice.ts` | ❓ Needs verification |
| **Auto-save debounce** | 2-second debounce | Split to `canvasPersistenceSlice.ts` | ❓ Needs verification |
| **Dirty detection** | Only save if changed | Split to `canvasPersistenceSlice.ts` | ❓ Needs verification |
| **Layout templates** | Pre-configured layouts | Split to `canvasTemplateSlice.ts` | ❓ Needs verification |
| **Auto-layout** | Backend-recommended layout | Split to `canvasTemplateSlice.ts` | ❓ Needs verification |
| **Curve presets** | Petrophysics standards | Split to `canvasTemplateSlice.ts` | ❓ Needs verification |

### **Action Required:**
- [ ] Verify all 41 features work after split
- [ ] Test store initialization
- [ ] Test canvas CRUD operations
- [ ] Test track/curve operations
- [ ] Test persistence (save/load)
- [ ] Test auto-save debounce
- [ ] Test template creation

---

## 🖼️ 5. WellCanvasView — Functionality Audit

### **Original Features (2,119 lines, single file)**

| Feature | Original Implementation | Current Status | Working? |
|---------|------------------------|----------------|----------|
| **Engine initialization** | Create CanvasEngine on mount | Split to `useCanvasEngine.ts` | ❓ Needs verification |
| **Engine cleanup** | Destroy engine on unmount | Split to `useCanvasEngine.ts` | ❓ Needs verification |
| **Canvas document binding** | Connect store to engine | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Curve data loading** | Fetch curve data from backend | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Metadata caching** | Cache curve metadata per well | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Depth range caching** | Cache well depth ranges | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Curve drop handling** | Drop curves from ProjectBrowser | Split to `useCanvasDragDrop.ts` | ❓ Needs verification |
| **Drop target resolution** | Track insertion logic | Split to `useCanvasDragDrop.ts` | ❓ Needs verification |
| **Curve property application** | Apply preset colors/scales | Split to `useCanvasDragDrop.ts` | ❓ Needs verification |
| **Drag overlay** | Visual feedback during drag | Split to `useCanvasDragDrop.ts` | ❓ Needs verification |
| **Track resizing** | Drag track edges to resize | Split to `useTrackResize.ts` | ❓ Needs verification |
| **Track reordering** | Drag tracks to reorder | Split to `useTrackReorder.ts` | ❓ Needs verification |
| **Baseline drag** | Drag reference line for shading | Split to `useBaselineDrag.ts` | ❓ Needs verification |
| **Keyboard shortcuts** | Delete, Escape, Cmd+S | Split to `useCanvasKeyboard.ts` | ❓ Needs verification |
| **Canvas context menu** | Right-click on canvas | Split to `useContextMenuHandlers.ts` | ❓ Needs verification |
| **Track context menu** | Right-click on track | Split to `useContextMenuHandlers.ts` | ❓ Needs verification |
| **Curve context menu** | Right-click on curve | Split to `useContextMenuHandlers.ts` | ❓ Needs verification |
| **Properties panel integration** | Show/hide panel --- | Split to `usePropertiesPanelHandlers.ts` | ❓ Needs verification |
| **Zoom controls** | Zoom in/out buttons | Split to `useCanvasViewport.ts` | ❓ Needs verification |
| **Fit to depth** | Reset viewport to full depth | Split to `useCanvasViewport.ts` | ❓ Needs verification |
| **Jump to depth** | Navigate to specific depth | Split to `useCanvasViewport.ts` | ❓ Needs verification |
| **Crosshair toggle** | Show/hide crosshair | Split to `useCanvasViewport.ts` | ❓ Needs verification |
| **Manual save** | Save button in tab bar | Split to `useCanvasEngine.ts` | ❓ Needs verification |
| **Auto-save** | Debounced auto-save | Split to `useCanvasEngine.ts` | ❓ Needs verification |
| **Save status** | Visual save indicators | Split to `useCanvasEngine.ts` | ❓ Needs verification |
| **Loading indicator** | Show loading spinner | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Error handling** | Display error messages | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Empty state** | Show message when no canvas | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Curve data fetching** | Fetch curve data from backend | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Curve data caching** | Cache curve data by ID | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Missing curve detection** | Identify missing curves | Split to `useCanvasData.ts` | ❓ Needs verification |
| **Curve data versioning** | Track data changes | Split to `useCanvasData.ts` | ❓ Needs verification |

### **Action Required:**
- [ ] Verify all 33 features work after split
- [ ] Test engine initialization/cleanup
- [ ] Test curve data loading
- [ ] Test drag-and-drop
- [ ] Test track resize/reorder
- [ ] Test baseline drag
- [ ] Test keyboard shortcuts
- [ ] Test context menus
- [ ] Test save system

---

## 🎯 Priority Fix List

### **CRITICAL (Must Fix First)**

1. **CanvasEngine Pixi.js Initialization** — If this doesn't work, nothing renders
2. **CurveTrack Curve Rendering** — Core functionality
3. **WellCanvasView Engine Integration** — Connects everything together
4. **canvasStore State Management** — All state operations

### **HIGH PRIORITY**

5. **Drag & Drop (Curve Drop)** — Core user workflow
6. **Track Resizing/Reordering** — Core user workflow
7. **Save/Load System** — Data persistence
8. **Context Menus** — User interaction

### **MEDIUM PRIORITY**

9. **Keyboard Shortcuts** — Power user features
10. **Baseline Drag** — Shading workflow
11. **Zoom Controls** — Navigation
12. **Jump to Depth** — Navigation

### **LOW PRIORITY**

13. **Save Status Indicators** — Nice-to-have
14. **Loading Indicators** — Nice-to-have
15. **Empty State Messages** — Nice-to-have

---

## 📋 Testing Checklist for Agent

### **CanvasEngine Tests**
- [ ] Canvas renders without errors
- [ ] Depth track displays correctly
- [ ] Curve tracks render with data
- [ ] Crosshair follows mouse
- [ ] Zoom works (mouse wheel)
- [ ] Pan works (drag)
- [ ] Resize observer works (window resize)
- [ ] Destroy cleans up properly

### **CurveTrack Tests**
- [ ] Curve lines render correctly
- [ ] Headers display (name, unit, min/max)
- [ ] Grid lines display
- [ ] Fill rendering works (boundary)
- [ ] Between-curve fill works
- [ ] Reference line fill works
- [ ] Hit testing works (click to select)
- [ ] Selection highlight works

### **CanvasTabBar Tests**
- [ ] Tabs display correctly
- [ ] Click tab switches canvas
- [ ] "+ New Canvas" creates canvas
- [ ] "x" button deletes canvas
- [ ] Double-click renames canvas
- [ ] Drag reorders tabs
- [ ] Save status shows correctly

### **canvasStore Tests**
- [ ] createCanvas() works
- [ ] deleteCanvas() works
- [ ] renameCanvas() works
- [ ] addTrack() works
- [ ] removeTrack() works
- [ ] addCurveToTrack() works
- [ ] removeCurveFromTrack() works
- [ ] selectCurve() works
- [ ] selectTrack() works
- [ ] saveCanvasesToDB() works
- [ ] loadCanvasesFromDB() works
- [ ] Auto-save works (debounced)

### **WellCanvasView Tests**
- [ ] Engine initializes on mount
- [ ] Engine destroys on unmount
- [ ] Curve data loads from backend
- [ ] Drag-drop curve from ProjectBrowser works
- [ ] Track resize works
- [ ] Track reorder works
- [ ] Baseline drag works
- [ ] Keyboard shortcuts work
- [ ] Context menus work
- [ ] Save works (manual + auto)

---

## 🚨 Known Issues to Investigate

1. **Import paths may be broken** — Files were split but imports may not have been updated
2. **Export mismatches** — Functions may have been renamed during split
3. **State synchronization** — Store slices may not be properly combined
4. **Event handler wiring** — Callbacks may not be properly connected
5. **Pixi.js lifecycle** — Engine init/destroy may be broken
6. **Render loop** — Dirty flag may not be triggering renders
7. **Drop target logic** — Complex logic may have been fragmented incorrectly
8. **Fill rendering** — Crossover detection may be broken
9. **Auto-save debounce** — Timer logic may be duplicated across slices
10. **Template application** — Template logic may be split incorrectly

---

## 📝 Agent Instructions

1. **Start with CanvasEngine** — Verify Pixi.js initialization works
2. **Test CurveTrack** — Verify curve rendering works
3. **Test WellCanvasView** — Verify engine integration works
4. **Test canvasStore** — Verify all CRUD operations work
5. **Test CanvasTabBar** — Verify tab management works
6. **Fix broken imports** — Update any broken import paths
7. **Fix export mismatches** — Ensure all exports match original functionality
8. **Test end-to-end** — Full canvas workflow test

**DO NOT rewrite from scratch** — Only fix broken imports, exports, and wiring.
**PRESERVE all existing logic** — The split files contain the correct logic, just need proper connection.

---

## ✅ Success Criteria

- [ ] All 126 original features work correctly
- [ ] No TypeScript errors
- [ ] No runtime errors in console
- [ ] Canvas renders correctly
- [ ] All user interactions work
- [ ] Save/load works correctly
- [ ] All tests pass
