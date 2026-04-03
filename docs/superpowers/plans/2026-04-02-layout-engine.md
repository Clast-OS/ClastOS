# Layout Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the single-view switcher with a react-mosaic multi-pane workspace that supports split layouts, persistent tab state, and collapsible resizable docks.

**Architecture:** `AppShell` replaces `MainLayout` as the top-level shell — it renders a toolbar, a react-mosaic grid of `DocumentPane`s, and two collapsible docks (project browser left, properties right). A new `workspaceStore` persists the mosaic layout, open documents per pane, and dock sizes. The three view types (`well_canvas`, `crossplot`, `workflow`) are rendered by a `DocumentRenderer` registry; home/settings continue to live in `appStore`.

**Tech Stack:** `react-mosaic-component` (new dep), Zustand persist, Tailwind CSS, TypeScript strict, React 19.

---

## File Map

| Path | Status | Responsibility |
|---|---|---|
| `src/renderer/stores/workspaceStore.types.ts` | CREATE | Types: `DocumentType`, `OpenDocument`, `PaneState`, `WorkspaceStore` interface |
| `src/renderer/stores/workspaceStore.ts` | CREATE | Zustand store impl + defaults + persist |
| `src/renderer/components/DocumentRenderer.tsx` | CREATE | Registry map: document.type → view component |
| `src/renderer/components/DocumentTabBar.tsx` | CREATE | Tab strip for one pane (open/close/activate) |
| `src/renderer/components/DocumentPane.tsx` | CREATE | Tab bar + active document rendered below |
| `src/renderer/components/useDockResize.ts` | CREATE | Mouse-drag resize hook (shared by both docks) |
| `src/renderer/components/ProjectBrowserDock.tsx` | CREATE | Collapsible, resizable left dock |
| `src/renderer/components/PropertiesDock.tsx` | CREATE | Collapsible, resizable right dock |
| `src/renderer/components/AppShell.tsx` | CREATE | Top shell: Toolbar + docks + mosaic + StatusBar |
| `src/renderer/App.tsx` | MODIFY | Render `<AppShell />` instead of `<MainLayout>` view switcher |
| `src/renderer/hooks/useAppKeyboardShortcuts.ts` | MODIFY | Remap Cmd+1-3 / Cmd+[ / Cmd+] |
| `src/renderer/index.css` | MODIFY | react-mosaic theme overrides |

---

## Task 1: Install react-mosaic-component

**Files:**
- Modify: `package.json` (via npm)

- [ ] **Step 1: Install the package**

```bash
cd /Users/evaristo_ariza/ClastOS
npm install react-mosaic-component
```

Expected output: added package, no peer-dep errors with React 19 (react-mosaic supports React 18+; types ship with the package).

- [ ] **Step 2: Verify types are available**

```bash
node -e "require('react-mosaic-component')" 2>&1 | head -3
```

Expected: no error. If types are missing: `npm install --save-dev @types/react-mosaic-component`

- [ ] **Step 3: Run typecheck to confirm baseline**

```bash
npm run typecheck
```

Expected: clean (0 errors).

---

## Task 2: workspaceStore.types.ts

**Files:**
- Create: `src/renderer/stores/workspaceStore.types.ts`

- [ ] **Step 1: Create the types file**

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
  projectBrowserWidth: number
  propertiesWidth: number
  projectBrowserCollapsed: boolean
  propertiesCollapsed: boolean
  setMosaicLayout: (l: MosaicNode<string> | null) => void
  openDocument: (doc: OpenDocument, paneId: string) => void
  closeDocument: (docId: string, paneId: string) => void
  setActiveDocument: (docId: string, paneId: string) => void
  setProjectBrowserWidth: (w: number) => void
  setPropertiesWidth: (w: number) => void
  toggleProjectBrowser: () => void
  toggleProperties: () => void
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

---

## Task 3: workspaceStore.ts

**Files:**
- Create: `src/renderer/stores/workspaceStore.ts`

- [ ] **Step 1: Create the store**

```typescript
// src/renderer/stores/workspaceStore.ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MosaicNode } from 'react-mosaic-component'
import type { WorkspaceStore, PaneState, OpenDocument } from './workspaceStore.types'

const DEFAULT_LAYOUT: MosaicNode<string> = {
  direction: 'row',
  first: 'pane-left',
  second: 'pane-right',
  splitPercentage: 60,
}

const DEFAULT_PANES: Record<string, PaneState> = {
  'pane-left': {
    documents: [{ id: 'well-canvas-default', type: 'well_canvas', title: 'Well Canvas' }],
    activeDocumentId: 'well-canvas-default',
  },
  'pane-right': {
    documents: [{ id: 'crossplot-default', type: 'crossplot', title: 'Crossplot 1' }],
    activeDocumentId: 'crossplot-default',
  },
}

export const useWorkspaceStore = create<WorkspaceStore>()(
  persist(
    (set) => ({
      mosaicLayout: DEFAULT_LAYOUT,
      panes: DEFAULT_PANES,
      projectBrowserWidth: 220,
      propertiesWidth: 280,
      projectBrowserCollapsed: false,
      propertiesCollapsed: false,

      setMosaicLayout: (l) => set({ mosaicLayout: l }),

      openDocument: (doc: OpenDocument, paneId: string) => set((state) => {
        const pane = state.panes[paneId] ?? { documents: [], activeDocumentId: null }
        const exists = pane.documents.find((d) => d.id === doc.id)
        if (exists) return { panes: { ...state.panes, [paneId]: { ...pane, activeDocumentId: doc.id } } }
        return { panes: { ...state.panes, [paneId]: { documents: [...pane.documents, doc], activeDocumentId: doc.id } } }
      }),

      closeDocument: (docId: string, paneId: string) => set((state) => {
        const pane = state.panes[paneId]
        if (!pane) return state
        const remaining = pane.documents.filter((d) => d.id !== docId)
        const activeDocumentId = pane.activeDocumentId === docId
          ? (remaining[remaining.length - 1]?.id ?? null)
          : pane.activeDocumentId
        return { panes: { ...state.panes, [paneId]: { documents: remaining, activeDocumentId } } }
      }),

      setActiveDocument: (docId: string, paneId: string) => set((state) => ({
        panes: { ...state.panes, [paneId]: { ...state.panes[paneId], activeDocumentId: docId } }
      })),

      setProjectBrowserWidth: (w) => set({ projectBrowserWidth: Math.max(160, Math.min(480, w)) }),
      setPropertiesWidth: (w) => set({ propertiesWidth: Math.max(200, Math.min(520, w)) }),
      toggleProjectBrowser: () => set((s) => ({ projectBrowserCollapsed: !s.projectBrowserCollapsed })),
      toggleProperties: () => set((s) => ({ propertiesCollapsed: !s.propertiesCollapsed })),
    }),
    {
      name: 'clastos-workspace',
      partialize: (s) => ({
        mosaicLayout: s.mosaicLayout,
        panes: s.panes,
        projectBrowserWidth: s.projectBrowserWidth,
        propertiesWidth: s.propertiesWidth,
        projectBrowserCollapsed: s.projectBrowserCollapsed,
        propertiesCollapsed: s.propertiesCollapsed,
      }),
    }
  )
)
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

- [ ] **Step 3: Commit**

```bash
cd /Users/evaristo_ariza/ClastOS
git add src/renderer/stores/workspaceStore.types.ts src/renderer/stores/workspaceStore.ts
git commit -m "feat(workspace): add workspaceStore with mosaic layout + dock state"
```

---

## Task 4: DocumentRenderer.tsx

**Files:**
- Create: `src/renderer/components/DocumentRenderer.tsx`

- [ ] **Step 1: Create the renderer**

```tsx
// src/renderer/components/DocumentRenderer.tsx
import type { OpenDocument } from '../stores/workspaceStore.types'
import WellCanvasView from '../views/WellCanvasView'
import AnalysisView from '../views/AnalysisView'
import WorkflowView from '../views/WorkflowView'

const RENDERERS: Record<string, React.ComponentType<any>> = {
  well_canvas: WellCanvasView,
  crossplot: AnalysisView,
  workflow: WorkflowView,
}

interface Props { document: OpenDocument }

export default function DocumentRenderer({ document }: Props) {
  const Renderer = RENDERERS[document.type]
  if (!Renderer) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 text-sm">
        Unknown document type: {document.type}
      </div>
    )
  }
  return <Renderer documentId={document.id} canvasId={document.canvasId} chartId={document.chartId} />
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean. Note: `WellCanvasView` accepts `isVisible?: boolean`, `AnalysisView` and `WorkflowView` take no props currently — extra props passed via spread are ignored in React, so no type error expected. If TS complains about unknown props, add explicit `_props?: Record<string, unknown>` to those views or cast `Renderer` as `React.ComponentType<Record<string, unknown>>`.

---

## Task 5: DocumentTabBar.tsx

**Files:**
- Create: `src/renderer/components/DocumentTabBar.tsx`

Style reference: `src/renderer/features/crossplot/components/TabBar.tsx` — same dark palette.

- [ ] **Step 1: Create the tab bar**

```tsx
// src/renderer/components/DocumentTabBar.tsx
import { X } from 'lucide-react'
import type { OpenDocument } from '../stores/workspaceStore.types'

interface Props {
  paneId: string
  documents: OpenDocument[]
  activeDocumentId: string | null
  onActivate: (id: string) => void
  onClose: (id: string) => void
}

export default function DocumentTabBar({ documents, activeDocumentId, onActivate, onClose }: Props) {
  return (
    <div className="h-9 bg-[#1A1D27] flex items-center border-b border-slate-800 select-none shrink-0 overflow-x-auto">
      {documents.map((doc) => (
        <div
          key={doc.id}
          onClick={() => onActivate(doc.id)}
          className={`group flex items-center h-full px-4 border-r border-slate-800 text-xs font-medium
            min-w-[120px] max-w-[200px] cursor-pointer transition-colors shrink-0
            ${doc.id === activeDocumentId
              ? 'bg-[#0F1117] text-slate-200'
              : 'text-slate-500 hover:text-slate-300 hover:bg-[#1A1D27]/80'
            }`}
        >
          <span className="truncate flex-1">{doc.title}</span>
          <button
            onClick={(e) => { e.stopPropagation(); onClose(doc.id) }}
            className="ml-2 opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-opacity shrink-0"
            aria-label={`Close ${doc.title}`}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

---

## Task 6: DocumentPane.tsx

**Files:**
- Create: `src/renderer/components/DocumentPane.tsx`

- [ ] **Step 1: Create the pane**

```tsx
// src/renderer/components/DocumentPane.tsx
import { useWorkspaceStore } from '../stores/workspaceStore'
import DocumentTabBar from './DocumentTabBar'
import DocumentRenderer from './DocumentRenderer'

interface Props { paneId: string }

export default function DocumentPane({ paneId }: Props) {
  const pane = useWorkspaceStore((s) => s.panes[paneId])
  const closeDocument = useWorkspaceStore((s) => s.closeDocument)
  const setActiveDocument = useWorkspaceStore((s) => s.setActiveDocument)

  if (!pane || pane.documents.length === 0) {
    return (
      <div className="flex flex-1 h-full items-center justify-center text-slate-500 text-sm">
        Empty pane — drag a document here
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      <DocumentTabBar
        paneId={paneId}
        documents={pane.documents}
        activeDocumentId={pane.activeDocumentId}
        onActivate={(id) => setActiveDocument(id, paneId)}
        onClose={(id) => closeDocument(id, paneId)}
      />
      <div className="flex-1 overflow-hidden">
        {pane.documents.map((doc) => (
          <div
            key={doc.id}
            className="h-full"
            style={{ display: doc.id === pane.activeDocumentId ? 'flex' : 'none' }}
          >
            <DocumentRenderer document={doc} />
          </div>
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/DocumentRenderer.tsx \
        src/renderer/components/DocumentTabBar.tsx \
        src/renderer/components/DocumentPane.tsx
git commit -m "feat(workspace): DocumentRenderer, DocumentTabBar, DocumentPane"
```

---

## Task 7: useDockResize.ts

**Files:**
- Create: `src/renderer/components/useDockResize.ts`

This hook is shared by both ProjectBrowserDock (right-edge drag) and PropertiesDock (left-edge drag).

- [ ] **Step 1: Create the hook**

```typescript
// src/renderer/components/useDockResize.ts
import { useCallback, useRef } from 'react'

interface UseDockResizeOptions {
  onResize: (width: number) => void
  /** 'right' = drag handle is on the right edge (left dock)
   *  'left'  = drag handle is on the left edge (right dock) */
  edge: 'right' | 'left'
}

export function useDockResize({ onResize, edge }: UseDockResizeOptions) {
  const startXRef = useRef(0)
  const startWidthRef = useRef(0)

  const onMouseDown = useCallback(
    (e: React.MouseEvent, currentWidth: number) => {
      e.preventDefault()
      startXRef.current = e.clientX
      startWidthRef.current = currentWidth

      const onMouseMove = (mv: MouseEvent) => {
        const delta = mv.clientX - startXRef.current
        const newWidth = edge === 'right'
          ? startWidthRef.current + delta
          : startWidthRef.current - delta
        onResize(newWidth)
      }

      const onMouseUp = () => {
        window.removeEventListener('mousemove', onMouseMove)
        window.removeEventListener('mouseup', onMouseUp)
      }

      window.addEventListener('mousemove', onMouseMove)
      window.addEventListener('mouseup', onMouseUp)
    },
    [onResize, edge]
  )

  return { onMouseDown }
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

---

## Task 8: ProjectBrowserDock.tsx

**Files:**
- Create: `src/renderer/components/ProjectBrowserDock.tsx`

- [ ] **Step 1: Create the dock**

```tsx
// src/renderer/components/ProjectBrowserDock.tsx
import { ChevronLeft, ChevronRight } from 'lucide-react'
import ProjectBrowser from './ProjectBrowser'
import { useDockResize } from './useDockResize'

interface Props {
  width: number
  collapsed: boolean
  onToggle: () => void
  onResize: (w: number) => void
}

export default function ProjectBrowserDock({ width, collapsed, onToggle, onResize }: Props) {
  const { onMouseDown } = useDockResize({ onResize, edge: 'right' })

  if (collapsed) {
    return (
      <div className="w-8 h-full bg-[#0D1117] border-r border-[#1E2530] flex flex-col items-center pt-2 shrink-0">
        <button onClick={onToggle} className="p-1 text-slate-500 hover:text-slate-300 transition-colors" title="Expand project browser">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="relative h-full shrink-0 flex" style={{ width }}>
      <div className="flex-1 h-full bg-[#0D1117] border-r border-[#1E2530] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-2 py-1 border-b border-[#1E2530] shrink-0">
          <span className="text-[11px] text-slate-500 uppercase tracking-widest font-jetbrains">Explorer</span>
          <button onClick={onToggle} className="p-1 text-slate-500 hover:text-slate-300 transition-colors" title="Collapse">
            <ChevronLeft className="w-3 h-3" />
          </button>
        </div>
        <div className="flex-1 overflow-hidden">
          <ProjectBrowser />
        </div>
      </div>
      {/* Resize handle */}
      <div
        className="absolute right-0 top-0 w-1 h-full cursor-col-resize hover:bg-[#3B82F6] transition-colors z-10"
        onMouseDown={(e) => onMouseDown(e, width)}
      />
    </div>
  )
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

---

## Task 9: PropertiesDock.tsx

**Files:**
- Create: `src/renderer/components/PropertiesDock.tsx`

The current properties panel is embedded deep inside `CanvasOverlay`. For this PR, `PropertiesDock` renders an informational placeholder — the full extraction of `PropertiesPanel` out of `CanvasOverlay` is a separate task. The dock structure (collapse, resize, persist) is what matters here.

- [ ] **Step 1: Create the dock**

```tsx
// src/renderer/components/PropertiesDock.tsx
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useDockResize } from './useDockResize'

interface Props {
  width: number
  collapsed: boolean
  onToggle: () => void
  onResize: (w: number) => void
}

export default function PropertiesDock({ width, collapsed, onToggle, onResize }: Props) {
  const { onMouseDown } = useDockResize({ onResize, edge: 'left' })

  if (collapsed) {
    return (
      <div className="w-8 h-full bg-[#0D1117] border-l border-[#1E2530] flex flex-col items-center pt-2 shrink-0">
        <button onClick={onToggle} className="p-1 text-slate-500 hover:text-slate-300 transition-colors" title="Expand properties">
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>
    )
  }

  return (
    <div className="relative h-full shrink-0 flex" style={{ width }}>
      {/* Resize handle */}
      <div
        className="absolute left-0 top-0 w-1 h-full cursor-col-resize hover:bg-[#3B82F6] transition-colors z-10"
        onMouseDown={(e) => onMouseDown(e, width)}
      />
      <div className="flex-1 h-full bg-[#0D1117] border-l border-[#1E2530] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-2 py-1 border-b border-[#1E2530] shrink-0">
          <span className="text-[11px] text-slate-500 uppercase tracking-widest font-jetbrains">Properties</span>
          <button onClick={onToggle} className="p-1 text-slate-500 hover:text-slate-300 transition-colors" title="Collapse">
            <ChevronRight className="w-3 h-3" />
          </button>
        </div>
        <div className="flex-1 flex items-center justify-center text-slate-600 text-xs px-4 text-center">
          Select a curve or track to see properties.
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/useDockResize.ts \
        src/renderer/components/ProjectBrowserDock.tsx \
        src/renderer/components/PropertiesDock.tsx
git commit -m "feat(workspace): dock panels with collapse + resize (ProjectBrowser + Properties)"
```

---

## Task 10: AppShell.tsx

**Files:**
- Create: `src/renderer/components/AppShell.tsx`

Note: The existing `Toolbar` and `StatusBar` live in `src/renderer/features/app/components/`. AppShell imports them directly. The existing `MainLayout` is replaced — do NOT delete it yet; App.tsx will stop importing it.

- [ ] **Step 1: Create AppShell**

```tsx
// src/renderer/components/AppShell.tsx
import { Mosaic, MosaicWindow } from 'react-mosaic-component'
import 'react-mosaic-component/react-mosaic-component.css'
import { useWorkspaceStore } from '../stores/workspaceStore'
import ProjectBrowserDock from './ProjectBrowserDock'
import PropertiesDock from './PropertiesDock'
import DocumentPane from './DocumentPane'
import Toolbar from '../features/app/components/Toolbar'
import StatusBar from '../features/app/components/StatusBar'
import { LoadingPanel } from '../features/loading/components/LoadingPanel'

export default function AppShell() {
  const mosaicLayout = useWorkspaceStore((s) => s.mosaicLayout)
  const setMosaicLayout = useWorkspaceStore((s) => s.setMosaicLayout)
  const projectBrowserWidth = useWorkspaceStore((s) => s.projectBrowserWidth)
  const propertiesWidth = useWorkspaceStore((s) => s.propertiesWidth)
  const projectBrowserCollapsed = useWorkspaceStore((s) => s.projectBrowserCollapsed)
  const propertiesCollapsed = useWorkspaceStore((s) => s.propertiesCollapsed)
  const toggleProjectBrowser = useWorkspaceStore((s) => s.toggleProjectBrowser)
  const toggleProperties = useWorkspaceStore((s) => s.toggleProperties)
  const setProjectBrowserWidth = useWorkspaceStore((s) => s.setProjectBrowserWidth)
  const setPropertiesWidth = useWorkspaceStore((s) => s.setPropertiesWidth)

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#0D1117] text-white font-inter">
      <Toolbar />
      <div className="flex flex-1 overflow-hidden">
        <ProjectBrowserDock
          width={projectBrowserWidth}
          collapsed={projectBrowserCollapsed}
          onToggle={toggleProjectBrowser}
          onResize={setProjectBrowserWidth}
        />
        <div className="flex-1 overflow-hidden relative">
          <Mosaic<string>
            renderTile={(paneId, path) => (
              <MosaicWindow<string> path={path} title="" renderToolbar={() => <></>}>
                <DocumentPane paneId={paneId} />
              </MosaicWindow>
            )}
            value={mosaicLayout}
            onChange={setMosaicLayout}
            className="clastos-mosaic h-full"
          />
          <LoadingPanel />
        </div>
        <PropertiesDock
          width={propertiesWidth}
          collapsed={propertiesCollapsed}
          onToggle={toggleProperties}
          onResize={setPropertiesWidth}
        />
      </div>
      <StatusBar />
    </div>
  )
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean. If `MosaicWindow` complains about `renderToolbar`, check the installed version's API — in react-mosaic-component v5+ the toolbar prop may differ. Adjust prop name if needed (check node_modules types).

- [ ] **Step 3: Commit**

```bash
git add src/renderer/components/AppShell.tsx
git commit -m "feat(workspace): AppShell with react-mosaic, docks, and document panes"
```

---

## Task 11: CSS Overrides

**Files:**
- Modify: `src/renderer/index.css`

- [ ] **Step 1: Find the end of index.css and append overrides**

Read `src/renderer/index.css` first, then append at the end:

```css
/* react-mosaic theme overrides */
.clastos-mosaic .mosaic-window {
  background: #0F1117;
  border: 1px solid #1E2530;
  border-radius: 0;
}

.clastos-mosaic .mosaic-window-toolbar {
  display: none;
}

.clastos-mosaic .mosaic-split {
  background: #1E2530;
  width: 4px;
}

.clastos-mosaic .mosaic-split:hover,
.clastos-mosaic .mosaic-split.-dragging {
  background: #3B82F6;
}

.clastos-mosaic .mosaic-tile {
  margin: 0;
}

.clastos-mosaic .mosaic-root {
  background: #0D1117;
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean (CSS changes don't affect TS).

---

## Task 12: Wire into App.tsx

**Files:**
- Modify: `src/renderer/App.tsx`

**Current App.tsx (lines 33-52)** renders `<MainLayout>` wrapping a view switcher. Replace the project-loaded branch entirely.

- [ ] **Step 1: Read App.tsx to confirm current content (already done in planning — see line 33-52)**

- [ ] **Step 2: Edit App.tsx — replace the project-loaded return**

Replace:
```tsx
    return (
        <div className={`h-full w-full transition-colors duration-200 ${isDragging ? 'bg-blue-500/10' : ''}`} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
            <MainLayout>
                <div className="h-full w-full animate-in fade-in duration-300">
                    <div className="h-full w-full" style={{ display: currentView === 'home' ? 'block' : 'none' }}><ProjectHome /></div>
                    <div className="h-full w-full" style={{ display: currentView === 'wellCanvas' ? 'block' : 'none' }}><WellCanvasView isVisible={currentView === 'wellCanvas'} /></div>
                    <div className="h-full w-full" style={{ display: currentView === 'analysis' ? 'block' : 'none' }}><AnalysisView /></div>
                    <div className="h-full w-full" style={{ display: currentView === 'workflow' ? 'block' : 'none' }}><WorkflowView /></div>
                    <div className="h-full w-full" style={{ display: currentView === 'settings' ? 'block' : 'none' }}><SettingsView /></div>
                </div>
            </MainLayout>
            {isDragging && (
                <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-blue-600/90 text-white shadow-2xl border-2 border-blue-400 animate-bounce flex items-center justify-center">
                        <span className="text-4xl leading-none font-semibold">+</span>
                    </div>
                </div>
            )}
        </div>
    );
```

With:
```tsx
    return (
        <div className={`h-full w-full transition-colors duration-200 ${isDragging ? 'bg-blue-500/10' : ''}`} onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>
            <AppShell />
            {isDragging && (
                <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
                    <div className="w-16 h-16 rounded-full bg-blue-600/90 text-white shadow-2xl border-2 border-blue-400 animate-bounce flex items-center justify-center">
                        <span className="text-4xl leading-none font-semibold">+</span>
                    </div>
                </div>
            )}
        </div>
    );
```

- [ ] **Step 3: Update imports in App.tsx**

Add at top:
```tsx
import AppShell from './components/AppShell'
```

Remove (no longer needed in App.tsx):
```tsx
import WellCanvasView from './views/WellCanvasView';
import AnalysisView from './views/AnalysisView';
import WorkflowView from './views/WorkflowView';
import SettingsView from './views/SettingsView';
import MainLayout from './features/app/components/MainLayout';
```

Keep:
```tsx
import { useAppInitialization } from './hooks/useAppInitialization';
import { useAppKeyboardShortcuts } from './hooks/useAppKeyboardShortcuts';
import { useAppTheme } from './hooks/useAppTheme';
import StatusBar from './features/app/components/StatusBar';
import WelcomeScreen from './views/WelcomeScreen';
import ProjectHome from './views/ProjectHome';
import ProjectsHomeSetup from './components/ProjectsHomeSetup';
import AppShell from './components/AppShell';
```

Note: `currentView` from `useAppTheme` is still used for the WelcomeScreen branch (`setCurrentView('home')`). Keep `useAppTheme` import and destructuring.

- [ ] **Step 4: Run typecheck**

```bash
npm run typecheck
```

Expected: clean. If `currentView` is now unused in the project-loaded branch, TypeScript may warn if strict unused-vars is on — remove the `currentView` destructure from that branch if needed (keep `setCurrentView`).

---

## Task 13: Update Keyboard Shortcuts

**Files:**
- Modify: `src/renderer/hooks/useAppKeyboardShortcuts.ts`

Current shortcuts: Cmd+1 → home, Cmd+2 → wellCanvas, Cmd+3 → analysis, Cmd+4 → workflow, Cmd+5 → settings.
New shortcuts (spec):
- Cmd+1 → open Well Canvas in pane-left
- Cmd+2 → open Crossplot in pane-right  
- Cmd+3 → open Workflow in pane-right
- Cmd+[ → toggle Project Browser
- Cmd+] → toggle Properties Panel

The old Cmd+N (new canvas) remains.

- [ ] **Step 1: Rewrite the keyboard shortcuts hook**

Replace entire file content:

```typescript
// src/renderer/hooks/useAppKeyboardShortcuts.ts
import { useEffect } from 'react'
import { useProjectStore } from '../shared/stores/projectStore'
import { useCanvasStore } from '../stores/canvasStore'
import { useWorkspaceStore } from '../stores/workspaceStore'

interface UseAppKeyboardShortcutsParams {
  getNextCanvasName: () => string
}

export function useAppKeyboardShortcuts({ getNextCanvasName }: UseAppKeyboardShortcutsParams) {
  const currentProject = useProjectStore((s) => s.currentProject)
  const createCanvas = useCanvasStore((s) => s.createCanvas)

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      if (!currentProject) return

      if (e.key === '1') {
        e.preventDefault()
        useWorkspaceStore.getState().openDocument({
          id: `well-canvas-${Date.now()}`,
          type: 'well_canvas',
          title: 'Well Canvas',
        }, 'pane-left')
        return
      }

      if (e.key === '2') {
        e.preventDefault()
        const n = useWorkspaceStore.getState().panes['pane-right']?.documents.length ?? 0
        useWorkspaceStore.getState().openDocument({
          id: `crossplot-${Date.now()}`,
          type: 'crossplot',
          title: `Crossplot ${n + 1}`,
        }, 'pane-right')
        return
      }

      if (e.key === '3') {
        e.preventDefault()
        useWorkspaceStore.getState().openDocument({
          id: `workflow-${Date.now()}`,
          type: 'workflow',
          title: 'Workflow',
        }, 'pane-right')
        return
      }

      if (e.key === '[') {
        e.preventDefault()
        useWorkspaceStore.getState().toggleProjectBrowser()
        return
      }

      if (e.key === ']') {
        e.preventDefault()
        useWorkspaceStore.getState().toggleProperties()
        return
      }

      if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        const canvasId = createCanvas(getNextCanvasName())
        useCanvasStore.getState().setActiveCanvas(canvasId)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [createCanvas, currentProject, getNextCanvasName])
}
```

- [ ] **Step 2: Run typecheck**

```bash
npm run typecheck
```

Expected: clean.

- [ ] **Step 3: Commit**

```bash
git add src/renderer/App.tsx \
        src/renderer/hooks/useAppKeyboardShortcuts.ts \
        src/renderer/index.css
git commit -m "feat(workspace): wire AppShell into App.tsx, remap keyboard shortcuts, add mosaic CSS"
```

---

## Task 14: Final Verification

- [ ] **Step 1: Full typecheck**

```bash
npm run typecheck
```

Expected: 0 errors.

- [ ] **Step 2: Backend tests**

```bash
cd /Users/evaristo_ariza/ClastOS
python -m pytest backend/tests/ -v 2>&1 | tail -20
```

Expected: 77 passed (or current passing count — no backend changes were made).

- [ ] **Step 3: Dev build smoke test**

```bash
npm run dev 2>&1 | head -20
```

Verify it starts without compile errors.

- [ ] **Step 4: Final commit**

```bash
git add -p  # stage any remaining unstaged changes
git commit -m "feat: layout engine with react-mosaic, dock panels, persistent workspace

- workspaceStore: mosaic layout + pane documents + dock sizes (all persisted)
- AppShell: replaces MainLayout, hosts mosaic + ProjectBrowserDock + PropertiesDock
- DocumentPane: tab bar per pane, all open documents maintained, empty-state
- DocumentTabBar: close [x] on hover, active tab highlight
- DocumentRenderer: registry for well_canvas / crossplot / workflow
- ProjectBrowserDock: collapsible (32px strip) + resizable (drag right edge)
- PropertiesDock: collapsible (32px strip) + resizable (drag left edge)
- useDockResize: shared mouse-drag resize hook
- Cmd+1/2/3: open documents; Cmd+[/]: toggle docks
- react-mosaic CSS overrides to match ClastOS dark theme"
```

---

## Spec Coverage Check

| Spec Section | Covered by Task |
|---|---|
| workspaceStore + persist | Task 3 |
| AppShell (Toolbar + mosaic + docks + StatusBar) | Task 10 |
| DocumentPane (tab bar + renderer) | Task 6 |
| DocumentTabBar (close on hover, active state) | Task 5 |
| DocumentRenderer (registry) | Task 4 |
| ProjectBrowserDock (collapse to 32px, resize) | Task 8 |
| PropertiesDock (collapse to 32px, resize) | Task 9 |
| Keyboard shortcuts (Cmd+1/2/3, Cmd+[/]) | Task 13 |
| CSS overrides | Task 11 |
| Wire into App.tsx | Task 12 |
| react-mosaic install | Task 1 |
| Default layout 60/40 split | Task 3 (DEFAULT_LAYOUT) |
| Drag mosaic divider to resize panes | Covered by react-mosaic built-in |
| Persist layout across restarts | Task 3 (zustand persist) |
| 80-line rule: all new files | All files are ≤80 lines |
| typecheck clean | Tasks 2/3/4/5/6/7/8/9/10/11/12/13 each end with typecheck |
| pytest 77/77 | Task 14 |

## Known Deviations from Spec

1. **PropertiesDock content**: The spec says "wrap the existing PropertiesPanel component." The current `PropertiesPanel` is deeply coupled to `CanvasOverlay` with 10+ props. Full extraction is a separate task — `PropertiesDock` renders an empty state for now, matching the spec's own fallback text: "Select a curve or track to see properties."

2. **`currentView` removal**: `appStore.currentView` is kept because `useAppTheme` and `WelcomeScreen` still use `setCurrentView('home')`. Removing it would require a separate refactor of the welcome flow.

3. **`SettingsView` and `ProjectHome`**: These views are not yet document types — they're accessible via Toolbar only. This matches the spirit of the spec (the mosaic only hosts `well_canvas`, `crossplot`, `workflow`).
