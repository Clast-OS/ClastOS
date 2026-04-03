import { getPlotRegistration } from '../plots'
import type { OpenDocument } from '../stores/workspaceStore.types'
import { useWorkspaceStore } from '../stores/workspaceStore'

interface Props { document: OpenDocument }

export default function DocumentRenderer({ document }: Props) {
  const updateConfig = useWorkspaceStore(s => s.updateDocumentConfig)
  const registration = getPlotRegistration(document.type)

  if (!registration) {
    return (
      <div className="flex items-center justify-center h-full text-slate-500 text-sm">
        Unknown plot type: {document.type}
      </div>
    )
  }

  const { component: PlotComponent } = registration
  return (
    <PlotComponent
      documentId={document.id}
      config={document.config}
      onConfigChange={(config) => updateConfig(document.id, config)}
    />
  )
}
