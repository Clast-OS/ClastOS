// src/renderer/stores/workspaceStore.ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MosaicNode } from 'react-mosaic-component'
import type { WorkspaceStore, PaneState, OpenDocument } from './workspaceStore.types'

const DEFAULT_LAYOUT: MosaicNode<string> = {
  type: 'split',
  direction: 'row',
  children: ['pane-left', 'pane-right'],
  splitPercentages: [60, 40],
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
        return { panes: { ...state.panes, [paneId]: { ...state.panes[paneId], activeDocumentId: docId } } }
      }),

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
