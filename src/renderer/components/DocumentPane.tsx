// src/renderer/components/DocumentPane.tsx
import { useWorkspaceStore } from '../stores/workspaceStore'
import DocumentRenderer from './DocumentRenderer'

interface Props { paneId: string }

export default function DocumentPane({ paneId }: Props) {
  const pane = useWorkspaceStore(s => s.panes[paneId])

  if (!pane || !pane.activeDocumentId) {
    return (
      <div className="h-full w-full bg-[#0F1117] flex items-center justify-center">
        <p className="text-slate-600 text-sm">Open a plot from the Plot menu above</p>
      </div>
    )
  }

  const doc = pane.documents.find(d => d.id === pane.activeDocumentId)
  if (!doc) return null

  return (
    <div className="h-full w-full bg-[#0F1117] overflow-hidden">
      <DocumentRenderer document={doc} />
    </div>
  )
}
