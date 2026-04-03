import { useContext } from 'react'
import { MosaicContext } from 'react-mosaic-component'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { getPlotRegistration } from '../plots'

interface Props {
  paneId: string
  path: number[]
}

export default function PaneToolbar({ paneId, path }: Props) {
  const { mosaicActions } = useContext(MosaicContext)
  const pane = useWorkspaceStore(s => s.panes[paneId])
  const doc = pane?.documents.find(d => d.id === pane.activeDocumentId)
  const registration = doc ? getPlotRegistration(doc.type) : null

  return (
    <div className="flex items-center justify-between h-8 px-3 bg-[#0D1117] border-b border-[#1E2530] select-none">
      <div className="flex items-center gap-2 text-sm text-slate-400">
        {registration && <registration.icon size={13} />}
        <span>{doc?.title ?? 'Empty'}</span>
      </div>
      <button
        onClick={() => mosaicActions.remove(path)}
        className="text-slate-600 hover:text-slate-300 transition-colors text-xs px-1"
        title="Close pane"
      >
        ×
      </button>
    </div>
  )
}
