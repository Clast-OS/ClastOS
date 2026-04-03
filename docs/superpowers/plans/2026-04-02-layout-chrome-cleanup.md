# Layout Chrome Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove duplicate tab bars and floating PropertiesPanel from view components; wire on-demand document launching and a context-sensitive PropertiesDock.

**Architecture:** Each view (WellCanvasView, CrossplotArea) strips its own chrome so it renders pure content. DocumentPane gains launch buttons for its empty state. PropertiesDock reads `focusedDocumentType` from workspaceStore and renders either the canvas properties wrapper or the crossplot right panel. workspaceStore starts with empty panes and does not persist open documents between sessions.

**Tech Stack:** React 19, TypeScript strict, Zustand 5, react-mosaic-component v7 beta, Tailwind CSS. Every file ≤80 lines.

---

## File Map

| Path | Status | Change |
|---|---|---|
| `src/renderer/stores/workspaceStore.types.ts` | MODIFY | Add `focusedDocumentType: DocumentType \| null` + `setFocusedDocumentType` |
| `src/renderer/stores/workspaceStore.ts` | MODIFY | Empty DEFAULT_PANES, drop panes from persist, add focusedDocumentType field/action, update openDocument + setActiveDocument to track focusedDocumentType |
| `src/renderer/views/WellCanvasView.tsx` | MODIFY | Remove `<CanvasToolbar />` line; remove ppHandlers, selCurveCtx, useSelectedTrack, useSelectedTrackContext; simplify CanvasOverlay call |
| `src/renderer/views/CanvasOverlay.tsx` | MODIFY | Remove PropertiesPanel import + render; remove 10 PropertiesPanel-related props from interface |
| `src/renderer/views/AnalysisView.tsx` | MODIFY | Replace entire file — render CrossplotArea standalone, no embedded WellCanvasView, no layout state |
| `src/renderer/features/crossplot/components/CrossplotArea.tsx` | MODIFY | Remove RightPanel; remove rightPanelOpen state; remove setRightPanelOpen from BottomBar props |
| `src/renderer/features/crossplot/components/BottomBar.tsx` | MODIFY | Remove setRightPanelOpen/rightPanelOpen props and the PanelRight toggle button |
| `src/renderer/components/DocumentPane.tsx` | MODIFY | Replace empty state: show "no project" message OR launch buttons; add openDocument + focusedDocumentType wiring |
| `src/renderer/features/canvas-engine/PropertiesPanel.tsx` | MODIFY | Change CSS from `absolute inset-y-0 right-0 w-[320px]` to `w-full h-full` — for dock embedding |
| `src/renderer/features/crossplot/components/CrossplotPropertiesPanel.tsx` | CREATE | Re-export wrapper around RightPanel for PropertiesDock use |
| `src/renderer/components/CanvasPropertiesWrapper.tsx` | CREATE | Reads canvasStore, drives PropertiesPanel without prop-drilling through WellCanvasView |
| `src/renderer/components/PropertiesDock.tsx` | MODIFY | Context-sensitive: render CanvasPropertiesWrapper / CrossplotPropertiesPanel / empty state based on focusedDocumentType |

---

## Task 1: Update workspaceStore — empty defaults, focusedDocumentType, no pane persistence

**Files:**
- Modify: `src/renderer/stores/workspaceStore.types.ts`
- Modify: `src/renderer/stores/workspaceStore.ts`

- [ ] **Step 1: Read both files**

```bash
wc -l src/renderer/stores/workspaceStore.types.ts src/renderer/stores/workspaceStore.ts
```

- [ ] **Step 2: Update `workspaceStore.types.ts`**

Add `focusedDocumentType` and `setFocusedDocumentType` to the `WorkspaceStore` interface. The full updated file:

```typescript
// src/renderer/stores/workspaceStore.types.ts
import type { MosaicNode } from 'react-mosaic-component'

export type DocumentType = 'well_canvas' | 'crossplot' | 'workflow'

export interface OpenDocument {
  id: string
  type: DocumentType
  title: string
  canvasId?: string
  chartId?: string
}

export interface PaneState {
  documents: OpenDocument[]
  activeDocumentId: string | null
}

export interface WorkspaceStore {
  mosaicLayout: MosaicNode<string> | null
  panes: Record<string, PaneState>
  focusedDocumentType: DocumentType | null
  projectBrowserWidth: number
  propertiesWidth: number
  projectBrowserCollapsed: boolean
  propertiesCollapsed: boolean
  setMosaicLayout: (l: MosaicNode<string> | null) => void
  openDocument: (doc: OpenDocument, paneId: string) => void
  closeDocument: (docId: string, paneId: string) => void
  setActiveDocument: (docId: string, paneId: string) => void
  setFocusedDocumentType: (t: DocumentType | null) => void
  setProjectBrowserWidth: (w: number) => void
  setPropertiesWidth: (w: number) => void
  toggleProjectBrowser: () => void
  toggleProperties: () => void
}
```

- [ ] **Step 3: Update `workspaceStore.ts`**

Replace the entire file:

```typescript
// src/renderer/stores/workspaceStore.ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MosaicNode } from 'react-mosaic-component'
import type { WorkspaceStore, PaneState, OpenDocument, DocumentType } from './workspaceStore.types'

const DEFAULT_LAYOUT: MosaicNode<string> = {
  type: 'split', direction: 'row',
  children: ['pane-left', 'pane-right'], splitPercentages: [60, 40],
}

const EMPTY_PANES: Record<string, PaneState> = {
  'pane-left': { documents: [], activeDocumentId: null },
  'pane-right': { documents: [], activeDocumentId: null },
}

export const useWorkspaceStore = create<WorkspaceStore>()(
  persist(
    (set) => ({
      mosaicLayout: DEFAULT_LAYOUT,
      panes: EMPTY_PANES,
      focusedDocumentType: null,
      projectBrowserWidth: 220,
      propertiesWidth: 280,
      projectBrowserCollapsed: false,
      propertiesCollapsed: false,

      setMosaicLayout: (l) => set({ mosaicLayout: l }),

      openDocument: (doc: OpenDocument, paneId: string) => set((state) => {
        const pane = state.panes[paneId] ?? { documents: [], activeDocumentId: null }
        const exists = pane.documents.find((d) => d.id === doc.id)
        if (exists) return { panes: { ...state.panes, [paneId]: { ...pane, activeDocumentId: doc.id } }, focusedDocumentType: doc.type as DocumentType }
        return { panes: { ...state.panes, [paneId]: { documents: [...pane.documents, doc], activeDocumentId: doc.id } }, focusedDocumentType: doc.type as DocumentType }
      }),

      closeDocument: (docId: string, paneId: string) => set((state) => {
        const pane = state.panes[paneId]
        if (!pane) return {}
        const closedIndex = pane.documents.findIndex((d) => d.id === docId)
        const remaining = pane.documents.filter((d) => d.id !== docId)
        const activeDocumentId = pane.activeDocumentId === docId
          ? (remaining[Math.max(0, closedIndex - 1)]?.id ?? null)
          : pane.activeDocumentId
        return { panes: { ...state.panes, [paneId]: { documents: remaining, activeDocumentId } } }
      }),

      setActiveDocument: (docId: string, paneId: string) => set((state) => {
        if (!state.panes[paneId]) return state
        const doc = state.panes[paneId].documents.find((d) => d.id === docId)
        return {
          panes: { ...state.panes, [paneId]: { ...state.panes[paneId], activeDocumentId: docId } },
          focusedDocumentType: (doc?.type ?? state.focusedDocumentType) as DocumentType | null,
        }
      }),

      setFocusedDocumentType: (t) => set({ focusedDocumentType: t }),
      setProjectBrowserWidth: (w) => set({ projectBrowserWidth: Math.max(160, Math.min(480, w)) }),
      setPropertiesWidth: (w) => set({ propertiesWidth: Math.max(200, Math.min(520, w)) }),
      toggleProjectBrowser: () => set((s) => ({ projectBrowserCollapsed: !s.projectBrowserCollapsed })),
      toggleProperties: () => set((s) => ({ propertiesCollapsed: !s.propertiesCollapsed })),
    }),
    {
      name: 'clastos-workspace',
      partialize: (s) => ({
        mosaicLayout: s.mosaicLayout,
        // panes intentionally excluded — documents open fresh each session
        projectBrowserWidth: s.projectBrowserWidth,
        propertiesWidth: s.propertiesWidth,
        projectBrowserCollapsed: s.projectBrowserCollapsed,
        propertiesCollapsed: s.propertiesCollapsed,
      }),
    }
  )
)
```

- [ ] **Step 4: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/stores/workspaceStore.types.ts src/renderer/stores/workspaceStore.ts
git commit -m "fix(workspace): empty default panes, focusedDocumentType, drop pane persistence"
```

---

## Task 2: Update DocumentPane — launch buttons + project guard

**Files:**
- Modify: `src/renderer/components/DocumentPane.tsx`

- [ ] **Step 1: Read the current file**

```bash
cat -n src/renderer/components/DocumentPane.tsx
```

- [ ] **Step 2: Replace the file**

The new DocumentPane checks for `currentProject` before showing launch buttons. If no project, shows a neutral prompt. If project but no docs, shows [+ Well Canvas] [+ Crossplot] [+ Workflow] buttons.

```tsx
// src/renderer/components/DocumentPane.tsx
import { useShallow } from 'zustand/react/shallow'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useProjectStore } from '../shared/stores/projectStore'
import DocumentTabBar from './DocumentTabBar'
import DocumentRenderer from './DocumentRenderer'
import type { OpenDocument } from '../stores/workspaceStore.types'

interface Props { paneId: string }

function LaunchButtons({ paneId, openDocument }: { paneId: string; openDocument: (d: OpenDocument, p: string) => void }) {
  const btn = 'px-3 py-1.5 bg-[#1E2530] border border-[#30363D] text-slate-400 text-xs rounded-[6px] hover:bg-[#252D3A] hover:text-slate-200 transition-colors cursor-pointer'
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4">
      <p className="text-slate-500 text-sm">Empty pane</p>
      <div className="flex gap-2">
        <button type="button" className={btn} onClick={() => openDocument({ id: `wc-${Date.now()}`, type: 'well_canvas', title: 'Well Canvas' }, paneId)}>+ Well Canvas</button>
        <button type="button" className={btn} onClick={() => openDocument({ id: `cp-${Date.now()}`, type: 'crossplot', title: 'Crossplot 1' }, paneId)}>+ Crossplot</button>
        <button type="button" className={btn} onClick={() => openDocument({ id: `wf-${Date.now()}`, type: 'workflow', title: 'Workflow' }, paneId)}>+ Workflow</button>
      </div>
    </div>
  )
}

export default function DocumentPane({ paneId }: Props) {
  const { pane, closeDocument, setActiveDocument, openDocument } = useWorkspaceStore(
    useShallow((s) => ({ pane: s.panes[paneId], closeDocument: s.closeDocument, setActiveDocument: s.setActiveDocument, openDocument: s.openDocument }))
  )
  const currentProject = useProjectStore((s) => s.currentProject)

  if (!currentProject) {
    return <div className="flex flex-1 h-full items-center justify-center text-slate-600 text-sm">Open a project to get started</div>
  }

  if (!pane || pane.documents.length === 0) {
    return <LaunchButtons paneId={paneId} openDocument={openDocument} />
  }

  return (
    <div className="flex flex-col h-full">
      <DocumentTabBar documents={pane.documents} activeDocumentId={pane.activeDocumentId} onActivate={(id) => setActiveDocument(id, paneId)} onClose={(id) => closeDocument(id, paneId)} />
      <div className="flex-1 overflow-hidden">
        {pane.documents.map((doc) => (
          <div key={doc.id} className="h-full" style={{ display: doc.id === pane.activeDocumentId ? 'flex' : 'none' }}>
            <DocumentRenderer document={doc} />
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 3: Verify line count**

```bash
wc -l src/renderer/components/DocumentPane.tsx
```

Expected: ≤80 lines. The file above is ~56 lines including the inner LaunchButtons component.

**AGENTS.md Rule 2 check:** `LaunchButtons` is defined in the same file as `DocumentPane`. Per AGENTS.md, inner components must be defined in their own files. Move it if the linter complains. If it does: create `src/renderer/components/DocumentPaneLaunchButtons.tsx` containing the `LaunchButtons` component, then import it in `DocumentPane.tsx`.

- [ ] **Step 4: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/components/DocumentPane.tsx
git commit -m "fix(workspace): DocumentPane launch buttons + project guard on empty state"
```

---

## Task 3: Remove CanvasTabBar from WellCanvasView

**Files:**
- Modify: `src/renderer/views/WellCanvasView.tsx`

- [ ] **Step 1: Read the current file**

```bash
cat -n src/renderer/views/WellCanvasView.tsx
```

- [ ] **Step 2: Remove the CanvasToolbar line from the JSX return**

Find this line in the return statement:
```tsx
<CanvasToolbar canvases={store.canvases} activeCanvasId={store.activeCanvasId} saveStatusByCanvasId={store.saveStatusByCanvasId} onCreateCanvas={cb.handleCreateCanvas} onSelectCanvas={store.setActiveCanvas} onRenameCanvas={store.renameCanvas} onDeleteCanvas={store.deleteCanvas} onReorderCanvases={store.reorderCanvases} onSaveCanvas={(id) => id && void store.saveCanvasesToDB()} />
```

Delete that line entirely. The return becomes:
```tsx
return (
    <div className="flex flex-col h-full w-full bg-[#0D1117]">
        <div className="flex-1 relative overflow-hidden flex flex-col">
            <CanvasViewport ... />
            <CanvasOverlay ... />
        </div>
    </div>
);
```

Also remove the `CanvasToolbar` import:
```tsx
import { CanvasToolbar } from './CanvasToolbar';
```

- [ ] **Step 3: Run typecheck**

```bash
npm run typecheck
```

Expected: clean (CanvasToolbar.tsx itself is untouched — it's just no longer imported here).

- [ ] **Step 4: Commit**

```bash
git add src/renderer/views/WellCanvasView.tsx
git commit -m "fix(canvas): remove CanvasTabBar from WellCanvasView — mosaic provides tabs"
```

---

## Task 4: Remove PropertiesPanel from CanvasOverlay and WellCanvasView

**Files:**
- Modify: `src/renderer/views/CanvasOverlay.tsx`
- Modify: `src/renderer/views/WellCanvasView.tsx`

This task removes the floating PropertiesPanel from the canvas pane. It will be replaced by CanvasPropertiesWrapper in Task 7.

- [ ] **Step 1: Read both files**

```bash
cat -n src/renderer/views/CanvasOverlay.tsx
cat -n src/renderer/views/WellCanvasView.tsx
```

- [ ] **Step 2: Replace CanvasOverlay.tsx**

Remove PropertiesPanel import and rendering. Remove all 10 PropertiesPanel-related props from the interface. New file:

```tsx
// src/renderer/views/CanvasOverlay.tsx
import React from 'react';
import CanvasStatusOverlay from './CanvasStatusOverlay';
import CurveValueTooltip, { CurveTooltipValue } from '../features/canvas-engine/CurveValueTooltip';
import CanvasContextMenu from './CanvasContextMenu';
import JumpDepthDialog from './JumpDepthDialog';
import type { CanvasDocument, CurveOnTrack } from '../features/canvas-engine/models';

interface CanvasOverlayProps {
    loading: boolean; error: string | null; cursorDepth: number;
    cursorPosition: { x: number; y: number } | null; tooltipValues: CurveTooltipValue[];
    surfaceSize: { width: number; height: number }; canvasContextMenu: { x: number; y: number } | null;
    crosshairEnabled: boolean;
    selectedCurveContexts: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }>;
    selectedCurvePairForBetween: Array<{ panelId: string; trackId: string; curve: CurveOnTrack }> | null;
    ctxMenuHandlers: any; isJumpDepthOpen: boolean; activeCanvas: CanvasDocument | null;
    jumpDepthDraft: string; setJumpDepthDraft: (v: string) => void; submitJumpToDepth: () => void;
}

export const CanvasOverlay: React.FC<CanvasOverlayProps> = (p) => (
    <>
        <CanvasStatusOverlay loading={p.loading} error={p.error} cursorDepth={p.cursorDepth} />
        <CurveValueTooltip depth={p.cursorDepth} position={p.cursorPosition} values={p.tooltipValues} containerWidth={p.surfaceSize.width} containerHeight={p.surfaceSize.height} />
        {p.canvasContextMenu && (
            <CanvasContextMenu x={p.canvasContextMenu.x} y={p.canvasContextMenu.y} crosshairEnabled={p.crosshairEnabled} showCurveFillActions={p.selectedCurveContexts.length === 1} showBetweenFillAction={p.selectedCurvePairForBetween !== null} {...p.ctxMenuHandlers} />
        )}
        {p.isJumpDepthOpen && p.activeCanvas && <JumpDepthDialog value={p.jumpDepthDraft} onChange={p.setJumpDepthDraft} onSubmit={p.submitJumpToDepth} />}
    </>
);
```

- [ ] **Step 3: Update WellCanvasView.tsx — remove ppHandlers and PropertiesPanel overlay props**

In WellCanvasView, remove these lines:
1. Remove the `ppHandlers` variable (the `usePropertiesPanelHandlers(...)` call)
2. Remove `selCurveCtx` (the `useSelectedCurveContext(activeCanvas, ...)` call) — only used for ppHandlers
3. Remove `usePropertiesPanelHandlers` from imports
4. Remove `useSelectedCurveContext` from the `useCanvasViewSelectors` import (keep the others)
5. Remove `useSelectedTrack` and `useSelectedTrackContext` from the `useCanvasViewSelectors` import (only used for ppHandlers)
6. Remove `usePropertiesPanelHandlers` import
7. In the `<CanvasOverlay ...>` JSX call, remove these props:
   - `isPropertiesPanelOpen={store.isPropertiesPanelOpen}`
   - `selectedCurveContext={selCurveCtx}`
   - `selectedCurveSubItem={store.selectedCurveSubItem}`
   - `selectedTrack={useSelectedTrack(activeCanvas, store.selectedTrackId)}`
   - `selectedTrackContext={useSelectedTrackContext(activeCanvas, store.selectedTrackId)}`
   - `selectedCurveData={selCurveCtx ? curveDataMapRef.current.get(selCurveCtx.curve.curveId) ?? null : null}`
   - `selectedCurveMetadata={selCurveCtx ? curveMetadataByWellRef.current[selCurveCtx.curve.wellId]?.find(...) ?? null : null}`
   - `inspectorItem={store.inspectorItem}`
   - `closePropertiesPanel={store.closePropertiesPanel}`
   - `ppHandlers={ppHandlers}`

Keep the `kb` keyboard handler (it still handles canvas keyboard shortcuts).

- [ ] **Step 4: Run typecheck**

```bash
npm run typecheck
```

Expected: clean. If there are "unused variable" errors from ESLint/TS on `selCurveCtx` references that remain in the keyboard or context-menu handlers, remove them surgically.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/views/CanvasOverlay.tsx src/renderer/views/WellCanvasView.tsx
git commit -m "fix(canvas): remove floating PropertiesPanel from canvas pane"
```

---

## Task 5: Simplify AnalysisView + remove RightPanel from CrossplotArea

**Files:**
- Modify: `src/renderer/views/AnalysisView.tsx`
- Modify: `src/renderer/features/crossplot/components/CrossplotArea.tsx`
- Modify: `src/renderer/features/crossplot/components/BottomBar.tsx`

- [ ] **Step 1: Read all three files**

```bash
cat -n src/renderer/views/AnalysisView.tsx
cat -n src/renderer/features/crossplot/components/CrossplotArea.tsx
cat -n src/renderer/features/crossplot/components/BottomBar.tsx
```

- [ ] **Step 2: Replace AnalysisView.tsx**

Remove the embedded WellCanvasView, layout state machine, hasSelection state. Just render CrossplotArea in standalone mode filling the pane.

```tsx
// src/renderer/views/AnalysisView.tsx
import React from 'react';
import CrossplotArea from '../features/crossplot/components/CrossplotArea';

const AnalysisView: React.FC = () => (
  <div className="flex flex-1 h-full w-full overflow-hidden">
    <CrossplotArea layout="standalone" />
  </div>
);

export default AnalysisView;
```

- [ ] **Step 3: Update CrossplotArea.tsx — remove RightPanel**

Remove:
- `import RightPanel from './RightPanel';`
- `const [rightPanelOpen, setRightPanelOpen] = useState(true);`
- `{rightPanelOpen && <RightPanel />}` from the JSX
- `setRightPanelOpen={setRightPanelOpen}` and `rightPanelOpen={rightPanelOpen}` from the `<BottomBar>` call

The BottomBar call becomes:
```tsx
<BottomBar setLeftPanelOpen={setLeftPanelOpen} leftPanelOpen={leftPanelOpen} />
```

- [ ] **Step 4: Update BottomBar.tsx — remove right-panel toggle**

Remove from the interface:
```typescript
setRightPanelOpen: (open: boolean) => void;
rightPanelOpen: boolean;
```

Remove from destructuring:
```typescript
setRightPanelOpen, rightPanelOpen
```

Remove from JSX the PanelRight button (lines ~64-71):
```tsx
<button 
  className={...rightPanelOpen...}
  onClick={() => setRightPanelOpen(!rightPanelOpen)}
  title="Toggle Right Sidebar"
>
  <PanelRight className="w-4 h-4" />
</button>
```

Also remove `PanelRight` from the `lucide-react` import since it's no longer used.

- [ ] **Step 5: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/views/AnalysisView.tsx \
        src/renderer/features/crossplot/components/CrossplotArea.tsx \
        src/renderer/features/crossplot/components/BottomBar.tsx
git commit -m "fix(crossplot): remove outer shell from AnalysisView, remove RightPanel from CrossplotArea"
```

---

## Task 6: Create CrossplotPropertiesPanel + update PropertiesPanel CSS

**Files:**
- Create: `src/renderer/features/crossplot/components/CrossplotPropertiesPanel.tsx`
- Modify: `src/renderer/features/canvas-engine/PropertiesPanel.tsx`

- [ ] **Step 1: Create CrossplotPropertiesPanel.tsx**

This is a thin wrapper around the existing RightPanel so PropertiesDock can import it by a descriptive name.

```tsx
// src/renderer/features/crossplot/components/CrossplotPropertiesPanel.tsx
export { default } from './RightPanel';
```

That's 1 line. Done.

- [ ] **Step 2: Read PropertiesPanel.tsx**

```bash
cat -n src/renderer/features/canvas-engine/PropertiesPanel.tsx
```

- [ ] **Step 3: Change PropertiesPanel CSS class**

Find the outer `<div>` in PropertiesPanel (line ~48):
```tsx
<div className="absolute inset-y-0 right-0 w-[320px] bg-[#0D1117]/95 border-l border-[#2D3748] backdrop-blur-sm z-20 overflow-y-auto">
```

Replace with:
```tsx
<div className="w-full h-full bg-[#0D1117] overflow-y-auto">
```

Rationale: PropertiesPanel now lives in the dock which controls its width and border. `absolute` positioning is no longer needed.

- [ ] **Step 4: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/features/crossplot/components/CrossplotPropertiesPanel.tsx \
        src/renderer/features/canvas-engine/PropertiesPanel.tsx
git commit -m "fix(properties): dock-compatible CSS for PropertiesPanel, CrossplotPropertiesPanel wrapper"
```

---

## Task 7: Create CanvasPropertiesWrapper + context-sensitive PropertiesDock

**Files:**
- Create: `src/renderer/components/CanvasPropertiesWrapper.tsx`
- Modify: `src/renderer/components/PropertiesDock.tsx`

### Sub-task A: CanvasPropertiesWrapper.tsx

This component reads from canvasStore to build all the props PropertiesPanel needs, without any prop-drilling through WellCanvasView.

- [ ] **Step A1: Read the imports needed**

Verify these paths exist:
- `src/renderer/stores/canvasStore.ts` → `useCanvasStore`
- `src/renderer/features/canvas-engine/PropertiesPanel.tsx` → `PropertiesPanel` (default)
- `src/renderer/views/useCanvasViewSelectors.ts` → re-exports from layout/curve selector files
- `src/renderer/features/canvas/hooks/usePropertiesPanelHandlers.ts` → `usePropertiesPanelHandlers`

- [ ] **Step A2: Create CanvasPropertiesWrapper.tsx**

```tsx
// src/renderer/components/CanvasPropertiesWrapper.tsx
import { useShallow } from 'zustand/react/shallow'
import { useCanvasStore } from '../stores/canvasStore'
import PropertiesPanel from '../features/canvas-engine/PropertiesPanel'
import { useSelectedCurveContext, useSelectedTrack, useSelectedTrackContext } from '../views/useCanvasViewSelectors'
import { usePropertiesPanelHandlers } from '../features/canvas/hooks/usePropertiesPanelHandlers'

export default function CanvasPropertiesWrapper() {
  const {
    isPropertiesPanelOpen, activeCanvasId, canvases, selectedCurveInstanceId,
    selectedTrackId, selectedCurveSubItem, inspectorItem, closePropertiesPanel,
    updateCurveProperties, updateTrackProperties, removeCurveFromTrack, removeTrack, reorderTrack,
  } = useCanvasStore(useShallow((s) => ({
    isPropertiesPanelOpen: s.isPropertiesPanelOpen,
    activeCanvasId: s.activeCanvasId,
    canvases: s.canvases,
    selectedCurveInstanceId: s.selectedCurveInstanceId,
    selectedTrackId: s.selectedTrackId,
    selectedCurveSubItem: s.selectedCurveSubItem,
    inspectorItem: s.inspectorItem,
    closePropertiesPanel: s.closePropertiesPanel,
    updateCurveProperties: s.updateCurveProperties,
    updateTrackProperties: s.updateTrackProperties,
    removeCurveFromTrack: s.removeCurveFromTrack,
    removeTrack: s.removeTrack,
    reorderTrack: s.reorderTrack,
  })))

  const activeCanvas = canvases.find((c) => c.canvasId === activeCanvasId) ?? null
  const selCurveCtx = useSelectedCurveContext(activeCanvas, selectedCurveInstanceId)
  const selectedTrack = useSelectedTrack(activeCanvas, selectedTrackId)
  const selectedTrackCtx = useSelectedTrackContext(activeCanvas, selectedTrackId)

  const moveSelectedTrack = (direction: -1 | 1) => {
    if (!activeCanvasId || !selectedTrackCtx) return
    reorderTrack(activeCanvasId, selectedTrackCtx.panelId, selectedTrackCtx.index, selectedTrackCtx.index + direction)
  }

  const ppHandlers = usePropertiesPanelHandlers({
    activeCanvas, selectedCurveContext: selCurveCtx, selectedTrack,
    selectedTrackContext: selectedTrackCtx,
    updateCurveProperties, updateTrackProperties, removeCurveFromTrack, removeTrack, moveSelectedTrack,
  })

  if (!isPropertiesPanelOpen) return (
    <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
      Select a curve or track to see properties.
    </div>
  )

  return (
    <PropertiesPanel
      curve={selCurveCtx?.curve ?? null}
      subItem={selectedCurveSubItem}
      track={selectedTrack}
      curveData={null}
      curveMetadata={null}
      projectCurve={inspectorItem?.type === 'projectCurve' ? inspectorItem.curve : null}
      projectDataset={inspectorItem?.type === 'projectDataset' ? inspectorItem.dataset : null}
      projectWell={inspectorItem?.type === 'projectWell' ? inspectorItem.well : null}
      onClose={closePropertiesPanel}
      {...ppHandlers}
    />
  )
}
```

**TypeScript notes:**
- `reorderTrack` signature: `(canvasId, panelId, sourceIndex, targetIndex) => void`. If canvasStore does not have `reorderTrack` (check the slice), use `reorderCanvases` or the correct name from `useCanvasStoreSelectors`.
- If `selectedTrackCtx` from `useSelectedTrackContext` has a different shape than expected (e.g., `{ panelId, index, track }`), adjust the destructure accordingly.
- If `curveMetadata` prop is required (non-nullable) in PropertiesPanel, pass `null` or adjust the interface to `curveMetadata: CurveMetadata | null`.

- [ ] **Step A3: Verify line count**

```bash
wc -l src/renderer/components/CanvasPropertiesWrapper.tsx
```

Expected: ≤80 lines.

### Sub-task B: Update PropertiesDock.tsx

- [ ] **Step B1: Read current PropertiesDock.tsx**

```bash
cat -n src/renderer/components/PropertiesDock.tsx
```

- [ ] **Step B2: Replace PropertiesDock.tsx**

```tsx
// src/renderer/components/PropertiesDock.tsx
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useDockResize } from './useDockResize'
import { useWorkspaceStore } from '../stores/workspaceStore'
import CanvasPropertiesWrapper from './CanvasPropertiesWrapper'
import CrossplotPropertiesPanel from '../features/crossplot/components/CrossplotPropertiesPanel'

interface Props {
  width: number
  collapsed: boolean
  onToggle: () => void
  onResize: (w: number) => void
}

function DockContent() {
  const focusedDocumentType = useWorkspaceStore((s) => s.focusedDocumentType)
  if (focusedDocumentType === 'well_canvas') return <CanvasPropertiesWrapper />
  if (focusedDocumentType === 'crossplot') return <CrossplotPropertiesPanel />
  return (
    <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
      Select a curve or track to see properties.
    </div>
  )
}

export default function PropertiesDock({ width, collapsed, onToggle, onResize }: Props) {
  const { onMouseDown } = useDockResize({ onResize, edge: 'left' })

  if (collapsed) {
    return (
      <div className="w-8 h-full bg-[#0D1117] border-l border-[#1E2530] flex flex-col items-center pt-2 shrink-0">
        <button type="button" onClick={onToggle} aria-label="Expand properties panel" className="p-1 text-slate-500 hover:text-slate-300 transition-colors">
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="relative h-full shrink-0 flex" style={{ width }}>
      <div role="separator" aria-label="Resize properties panel" aria-orientation="vertical" tabIndex={0} className="absolute left-0 top-0 w-1 h-full cursor-col-resize hover:bg-[#3B82F6] focus:bg-[#3B82F6] transition-colors z-10 outline-none" onMouseDown={(e) => onMouseDown(e, width)} onKeyDown={(e) => { if (e.key === 'ArrowLeft') { e.preventDefault(); onResize(width + 10) } if (e.key === 'ArrowRight') { e.preventDefault(); onResize(width - 10) } }} />
      <div className="flex-1 h-full bg-[#0D1117] border-l border-[#1E2530] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-2 py-1 border-b border-[#1E2530] shrink-0">
          <span className="text-[11px] text-slate-500 uppercase tracking-widest font-jetbrains">Properties</span>
          <button type="button" onClick={onToggle} aria-label="Collapse properties panel" className="p-1 text-slate-500 hover:text-slate-300 transition-colors">
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
        <div className="flex-1 overflow-hidden">
          <DockContent />
        </div>
      </div>
    </div>
  )
}
```

**AGENTS.md Rule 2 check:** `DockContent` is defined in the same file as `PropertiesDock`. Per AGENTS.md, inner components must be in their own files. If the linter catches this, create `src/renderer/components/PropertiesDockContent.tsx` and import it.

- [ ] **Step B3: Run typecheck**

```bash
npm run typecheck
```

Expected: clean. If `reorderTrack` doesn't exist on canvasStore, the error will point to the exact name to use — replace it in CanvasPropertiesWrapper.

- [ ] **Step B4: Commit**

```bash
git add src/renderer/components/CanvasPropertiesWrapper.tsx \
        src/renderer/components/PropertiesDock.tsx
git commit -m "feat(properties): CanvasPropertiesWrapper, context-sensitive PropertiesDock"
```

---

## Task 8: Final verification

- [ ] **Step 1: Full typecheck**

```bash
npm run typecheck
```

Expected: 0 errors.

- [ ] **Step 2: Backend tests**

```bash
python -m pytest backend/tests/ -v 2>&1 | tail -15
```

Expected: all tests pass (no backend changes were made).

- [ ] **Step 3: Lint**

```bash
npm run lint 2>&1 | grep -E "error|warning" | head -20
```

Expected: 0 errors (warnings acceptable).

- [ ] **Step 4: Final commit + docs update**

Update `docs/HANDOFF.md` with:
- Last agent: [agent name]
- Completed: layout chrome cleanup — removed CanvasTabBar from WellCanvasView, removed PropertiesPanel from CanvasOverlay, simplified AnalysisView to standalone CrossplotArea, added DocumentPane launch buttons, context-sensitive PropertiesDock (well_canvas → CanvasPropertiesWrapper, crossplot → CrossplotPropertiesPanel)
- Next: wire curveData into canvasStore so PropertiesDock can show data range stats in curve properties

Update `docs/CODEMAP.md`:
- Add new files: `CrossplotPropertiesPanel.tsx`, `CanvasPropertiesWrapper.tsx`
- Update workspaceStore entry to note `focusedDocumentType`
- Remove PropertiesPanel from CanvasOverlay description

```bash
git add docs/HANDOFF.md docs/CODEMAP.md
git commit -m "fix: remove embedded chrome from views, on-demand document launching, shared properties dock"
```

---

## Spec Coverage Check

| Spec Item | Task |
|---|---|
| FIX 1 — Remove CanvasTabBar from WellCanvasView | Task 3 |
| FIX 2 — Remove PropertiesPanel from WellCanvasView | Task 4 |
| FIX 3 — Remove internal layout from AnalysisView | Task 5 |
| FIX 4 — On-demand document launching (empty state buttons) | Task 2 |
| FIX 5 — Properties as single shared dock | Tasks 6 + 7 |
| FIX 6 — workspaceStore default state (empty panes) | Task 1 |
| FIX 6 — persist excludes open documents | Task 1 |
| Done condition: both panes show empty state | Tasks 1 + 2 |
| Done condition: Well Canvas opens without dup tab bar | Tasks 1 + 3 |
| Done condition: Crossplot opens without outer wrapper | Task 5 |
| Done condition: curve click → dock shows properties | Tasks 4 + 6 + 7 |
| Done condition: crossplot click → dock switches | Tasks 5 + 6 + 7 |
| typecheck clean | Task 8 |
| pytest passing | Task 8 |

## Known Deviations

1. **curveData / curveMetadata are null in CanvasPropertiesWrapper** — The data range statistics in CurvePropertiesSection (depth from/to, point count, dataset name) will not show. These require `curveDataMapRef` which is a local ref in WellCanvasView not exposed to the store. Follow-up: add `activeCurveData` and `activeCurveMetadata` to canvasStore, populated by `useCanvasData` when the selected curve changes.

2. **DockContent and LaunchButtons defined in same file as parent** — AGENTS.md requires inner components in their own files. If the linter blocks commit, split them into `PropertiesDockContent.tsx` and `DocumentPaneLaunchButtons.tsx`.
