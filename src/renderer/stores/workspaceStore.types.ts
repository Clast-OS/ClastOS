// src/renderer/stores/workspaceStore.types.ts
import type { MosaicNode } from 'react-mosaic-component'

export type DocumentType = 'well_canvas' | 'crossplot' | 'workflow' | string

export interface OpenDocument {
  id: string
  type: DocumentType
  title: string
  canvasId?: string
  chartId?: string
  config?: unknown
  createdAt?: number
  modifiedAt?: number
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
  openDocument: (doc: OpenDocument, paneId?: string) => void
  closeDocument: (docId: string, paneId: string) => void
  setActiveDocument: (docId: string, paneId: string) => void
  updateDocumentConfig: (docId: string, config: unknown) => void
  setFocusedDocumentType: (t: DocumentType | null) => void
  setProjectBrowserWidth: (w: number) => void
  setPropertiesWidth: (w: number) => void
  toggleProjectBrowser: () => void
  toggleProperties: () => void
}
