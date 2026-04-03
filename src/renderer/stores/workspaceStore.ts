// src/renderer/stores/workspaceStore.ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { MosaicNode } from 'react-mosaic-component'
import type { WorkspaceStore, PaneState, OpenDocument, DocumentType } from './workspaceStore.types'

const DEFAULT_LAYOUT: MosaicNode<string> = 'pane-main'

const DEFAULT_PANES: Record<string, PaneState> = {
  'pane-main': { documents: [], activeDocumentId: null },
}

export const useWorkspaceStore = create<WorkspaceStore>()(
  persist(
    (set) => ({
      mosaicLayout: DEFAULT_LAYOUT,
      panes: DEFAULT_PANES,
      focusedDocumentType: null,
      projectBrowserWidth: 220,
      propertiesWidth: 280,
      projectBrowserCollapsed: false,
      propertiesCollapsed: false,

      setMosaicLayout: (l) => set({ mosaicLayout: l }),

      openDocument: (doc: OpenDocument, paneId?: string) => set((state) => {
        const targetPaneId = paneId ?? Object.keys(state.panes)[0] ?? 'pane-main'
        const pane = state.panes[targetPaneId] ?? { documents: [], activeDocumentId: null }
        const exists = pane.documents.find((d) => d.id === doc.id)
        if (exists) return { panes: { ...state.panes, [targetPaneId]: { ...pane, activeDocumentId: doc.id } }, focusedDocumentType: doc.type as DocumentType }
        return { panes: { ...state.panes, [targetPaneId]: { documents: [...pane.documents, doc], activeDocumentId: doc.id } }, focusedDocumentType: doc.type as DocumentType }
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
      version: 2,
      migrate: (persisted: unknown, version: number) => {
        // Reset on schema change — old two-pane layout is no longer valid
        if (version < 2) {
          return {
            mosaicLayout: DEFAULT_LAYOUT,
            panes: DEFAULT_PANES,
            projectBrowserWidth: 220,
            propertiesWidth: 280,
            projectBrowserCollapsed: false,
            propertiesCollapsed: false,
          }
        }
        return persisted as Record<string, unknown>
      },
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
