import { useWorkspaceStore } from '../stores/workspaceStore'
import { getPlotRegistration } from '../plots'

export default function PropertiesDockContent() {
  const { workspaces, activeWorkspaceId } = useWorkspaceStore((s) => ({
    workspaces: s.workspaces,
    activeWorkspaceId: s.activeWorkspaceId,
  }))

  const workspace = workspaces.find(w => w.id === activeWorkspaceId)
  if (!workspace) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select a curve or track to see properties.
      </div>
    )
  }

  const { Model: FlexModel } = require('flexlayout-react')
  const model = FlexModel.fromJson(workspace.layout)
  const activeTabset = model.getActiveTabset()
  if (!activeTabset) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select a curve or track to see properties.
      </div>
    )
  }

  const selected = activeTabset.getSelectedNode()
  if (!selected) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select a curve or track to see properties.
      </div>
    )
  }

  const plotType = selected.getComponent()
  const registration = getPlotRegistration(plotType ?? '')
  if (!registration) return null

  const PropsComponent = registration.propertiesComponent
  return (
    <PropsComponent
      documentId={selected.getId()}
      config={selected.getConfig()}
      onConfigChange={() => {}}
    />
  )
}
