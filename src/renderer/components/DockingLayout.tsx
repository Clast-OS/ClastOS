import { useMemo, useCallback, useRef } from 'react'
import { Layout, Model, TabNode, IJsonModel } from 'flexlayout-react'
import 'flexlayout-react/style/dark.css'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { getPlotRegistration } from '../plots'

const EMPTY_LAYOUT: IJsonModel = {
  global: {
    tabEnableClose: true,
    splitterSize: 4,
    tabSetEnableTabStrip: true,
  },
  borders: [],
  layout: {
    type: 'row',
    weight: 100,
    children: [{
      type: 'tabset',
      id: 'tabset-main',
      weight: 100,
      active: true,
      children: []
    }]
  }
}

export default function DockingLayout() {
  const activeWorkspaceId = useWorkspaceStore(s => s.activeWorkspaceId)
  const workspaces = useWorkspaceStore(s => s.workspaces)
  const updateWorkspaceLayout = useWorkspaceStore(s => s.updateWorkspaceLayout)

  const workspace = workspaces.find(w => w.id === activeWorkspaceId)

  // Rebuild model when layout changes (new tabs, splits, etc.)
  // Use a ref to prevent the loop: store update → model rebuild → onModelChange → store update
  const lastLayoutRef = useRef<string | null>(null)

  const layoutKey = JSON.stringify(workspace?.layout)

  const model = useMemo(() => {
    if (!workspace) return null
    lastLayoutRef.current = layoutKey
    try {
      return Model.fromJson(workspace.layout)
    } catch {
      return Model.fromJson(EMPTY_LAYOUT)
    }
  }, [layoutKey])

  const handleModelChange = useCallback((m: Model) => {
    if (!workspace) return
    const json = m.toJson()
    // Only write back if the layout actually changed from what we last built
    if (JSON.stringify(json) !== lastLayoutRef.current) {
      lastLayoutRef.current = JSON.stringify(json)
      updateWorkspaceLayout(workspace.id, json)
    }
  }, [workspace?.id, updateWorkspaceLayout])

  const factory = useCallback((node: TabNode) => {
    const plotType = node.getComponent() ?? ''
    const config = node.getConfig()
    const registration = getPlotRegistration(plotType)
    if (!registration) {
      return (
        <div className="flex items-center justify-center h-full text-slate-500 text-sm">
          Unknown plot type: {plotType}
        </div>
      )
    }
    const PlotComponent = registration.component
    return (
      <PlotComponent
        documentId={node.getId()}
        config={config ?? {}}
        onConfigChange={() => {}}
      />
    )
  }, [])

  if (!workspace || !model) {
    return (
      <div style={{ position: 'absolute', inset: 0, background: '#0F1117' }} className="flex items-center justify-center">
        <p className="text-slate-600 text-sm">
          Open a plot from the Plot menu above
        </p>
      </div>
    )
  }

  return (
    <div style={{
      position: 'absolute',
      top: 0, left: 0, right: 0, bottom: 0,
      background: '#0F1117',
    }}>
      <Layout
        model={model}
        factory={factory}
        onModelChange={handleModelChange}
      />
    </div>
  )
}
