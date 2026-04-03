import { useMemo } from 'react'
import { Model, TabNode } from 'flexlayout-react'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { getPlotRegistration } from '../plots'

export default function PropertiesDockContent() {
  const workspaces = useWorkspaceStore((s) => s.workspaces)
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId)

  const workspace = workspaces.find(w => w.id === activeWorkspaceId)

  const model = useMemo(
    () => workspace ? Model.fromJson(workspace.layout) : null,
    [workspace?.id]
  )

  if (!workspace || !model) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select a curve or track to see properties.
      </div>
    )
  }

  const activeTabset = model.getActiveTabset()
  if (!activeTabset) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Select a curve or track to see properties.
      </div>
    )
  }

  const selected = activeTabset.getSelectedNode() as TabNode | null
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
