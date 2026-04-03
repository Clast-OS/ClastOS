// src/renderer/components/DocumentPane.tsx
import { useShallow } from 'zustand/react/shallow'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { useProjectStore } from '../shared/stores/projectStore'
import DocumentTabBar from './DocumentTabBar'
import DocumentRenderer from './DocumentRenderer'
import DocumentPaneLaunchButtons from './DocumentPaneLaunchButtons'

interface Props { paneId: string }

export default function DocumentPane({ paneId }: Props) {
  const { pane, closeDocument, setActiveDocument, openDocument } = useWorkspaceStore(
    useShallow((s) => ({
      pane: s.panes[paneId],
      closeDocument: s.closeDocument,
      setActiveDocument: s.setActiveDocument,
      openDocument: s.openDocument,
    }))
  )
  const currentProject = useProjectStore((s) => s.currentProject)

  if (!currentProject) {
    return (
      <div className="flex flex-1 h-full items-center justify-center text-slate-600 text-sm">
        Open a project to get started
      </div>
    )
  }

  if (!pane || pane.documents.length === 0) {
    return <DocumentPaneLaunchButtons paneId={paneId} openDocument={openDocument} />
  }

  return (
    <div className="flex flex-col h-full">
      <DocumentTabBar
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
