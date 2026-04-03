import { useWorkspaceStore } from '../stores/workspaceStore'
import { getPlotRegistration } from '../plots'

export default function PropertiesDockContent() {
  const panes = useWorkspaceStore(s => s.panes)
  const updateConfig = useWorkspaceStore(s => s.updateDocumentConfig)

  const activeDoc = Object.values(panes)
    .flatMap(p => p.documents)
    .find(d => Object.values(panes).some(p => p.activeDocumentId === d.id)) ?? null

  if (!activeDoc) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select a curve or track to see properties.
      </div>
    )
  }

  const registration = getPlotRegistration(activeDoc.type)
  if (!registration) return null

  const { propertiesComponent: PropsComponent } = registration
  return (
    <PropsComponent
      documentId={activeDoc.id}
      config={activeDoc.config}
      onConfigChange={(config) => updateConfig(activeDoc.id, config)}
    />
  )
}
