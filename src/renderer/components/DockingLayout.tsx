import { useRef, useMemo, useCallback } from 'react'
import { Layout, Model, TabNode } from 'flexlayout-react'
import 'flexlayout-react/style/light.css'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { getPlotRegistration } from '../plots'

export default function DockingLayout() {
  const workspaces = useWorkspaceStore((s) => s.workspaces)
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId)
  const updateWorkspaceLayout = useWorkspaceStore((s) => s.updateWorkspaceLayout)

  const workspace = workspaces.find(w => w.id === activeWorkspaceId)
  const modelRef = useRef<Model | null>(null)

  const model = useMemo(() => {
    if (!workspace) return null
    if (modelRef.current) return modelRef.current
    modelRef.current = Model.fromJson(workspace.layout)
    return modelRef.current
  }, [workspace?.id])

  const handleModelChange = useCallback((m: Model) => {
    if (workspace) updateWorkspaceLayout(workspace.id, m.toJson())
  }, [workspace?.id, updateWorkspaceLayout])

  const factory = useCallback((node: TabNode) => {
    const plotType = node.getComponent()
    const config = node.getConfig()
    const registration = getPlotRegistration(plotType ?? '')
    if (!registration) return null
    const PlotComponent = registration.component
    return (
      <PlotComponent
        documentId={node.getId()}
        config={config}
        onConfigChange={() => {}}
      />
    )
  }, [])

  if (!workspace || !model) {
    return (
      <div className="flex-1 bg-[#0F1117] flex items-center justify-center">
        <p className="text-slate-600 text-sm">Open a plot from the Plot menu above</p>
      </div>
    )
  }

  return (
    <div className="flex-1 relative bg-[#0F1117] overflow-hidden">
      <Layout
        model={model}
        factory={factory}
        onModelChange={handleModelChange}
      />
    </div>
  )
}
