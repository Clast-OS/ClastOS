// src/renderer/stores/workspaceStore.ts
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import type { MosaicNode } from 'react-mosaic-component'
import type { WorkspaceStore, PaneState, OpenDocument, DocumentType } from './workspaceStore.types'
import { electronStorage } from '../lib/electronStorage'

const DEFAULT_LAYOUT: MosaicNode<string> | null = null

const DEFAULT_PANES: Record<string, PaneState> = {}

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

      openDocument: (doc: OpenDocument) => set((state) => {
        const activePanes = Object.entries(state.panes)
          .filter(([, p]) => p.documents.length > 0)

        for (const [, pane] of activePanes) {
          if (pane.documents.find(d => d.id === doc.id)) return state
        }

        const newPaneId = `pane-${Date.now()}`
        const newPaneState = { documents: [doc], activeDocumentId: doc.id }

        if (activePanes.length === 0) {
          return {
            mosaicLayout: newPaneId,
            panes: { [newPaneId]: newPaneState },
            focusedDocumentType: doc.type as DocumentType,
          }
        }

        const newLayout: MosaicNode<string> = {
          type: 'split',
          direction: 'row',
          children: [state.mosaicLayout!, newPaneId],
          splitPercentages: [
            Math.round(100 * activePanes.length / (activePanes.length + 1)),
            Math.round(100 / (activePanes.length + 1)),
          ],
        }

        return {
          mosaicLayout: newLayout,
          panes: { ...state.panes, [newPaneId]: newPaneState },
          focusedDocumentType: doc.type as DocumentType,
        }
      }),

      closeDocument: (_docId: string, paneId: string) => set((state) => {
        const { [paneId]: _, ...remainingPanes } = state.panes
        return { panes: remainingPanes }
      }),

      setActiveDocument: (docId: string, paneId: string) => set((state) => {
        if (!state.panes[paneId]) return state
        const doc = state.panes[paneId].documents.find((d) => d.id === docId)
        return {
          panes: { ...state.panes, [paneId]: { ...state.panes[paneId], activeDocumentId: docId } },
          focusedDocumentType: (doc?.type ?? state.focusedDocumentType) as DocumentType | null,
        }
      }),

      updateDocumentConfig: (docId: string, config: unknown) => set((state) => {
        const updatedPanes = { ...state.panes }
        for (const paneId in updatedPanes) {
          const pane = updatedPanes[paneId]
          const idx = pane.documents.findIndex(d => d.id === docId)
          if (idx !== -1) {
            const docs = [...pane.documents]
            docs[idx] = { ...docs[idx], config, modifiedAt: Date.now() }
            updatedPanes[paneId] = { ...pane, documents: docs }
            break
          }
        }
        return { panes: updatedPanes }
      }),

      setFocusedDocumentType: (t) => set({ focusedDocumentType: t }),
      setProjectBrowserWidth: (w) => set({ projectBrowserWidth: Math.max(160, Math.min(480, w)) }),
      setPropertiesWidth: (w) => set({ propertiesWidth: Math.max(200, Math.min(520, w)) }),
      toggleProjectBrowser: () => set((s) => ({ projectBrowserCollapsed: !s.projectBrowserCollapsed })),
      toggleProperties: () => set((s) => ({ propertiesCollapsed: !s.propertiesCollapsed })),
    }),
    {
      name: 'clastos-workspace',
      storage: createJSONStorage(() => electronStorage),
      version: 5,
      migrate: () => ({
        mosaicLayout: DEFAULT_LAYOUT,
        panes: DEFAULT_PANES,
        projectBrowserWidth: 220,
        propertiesWidth: 280,
        projectBrowserCollapsed: false,
        propertiesCollapsed: false,
      }),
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
