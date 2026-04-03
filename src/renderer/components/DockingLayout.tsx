import { useMemo, useCallback, useRef } from 'react'
import { Layout, Model, TabNode, IJsonModel } from 'flexlayout-react'
import 'flexlayout-react/style/dark.css'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { getPlotRegistration } from '../plots'

// Stable empty layout with one tabset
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
  // ALL hooks must be called before any return
  const activeWorkspaceId = useWorkspaceStore(
    s => s.activeWorkspaceId
  )
  const workspaces = useWorkspaceStore(s => s.workspaces)
  const updateWorkspaceLayout = useWorkspaceStore(
    s => s.updateWorkspaceLayout
  )

  const workspace = workspaces.find(
    w => w.id === activeWorkspaceId
  )

  // Build layout key only from tab structure,
  // NOT the full layout — avoids remount on splitter drag
  const layoutKey = useMemo(() => {
    if (!workspace) return 'empty'
    try {
      const layout = workspace.layout.layout
      return JSON.stringify(layout)
    } catch {
      return 'empty'
    }
  }, [workspace?.layout.layout])

  // Track previous key to only remount when tabs change
  const prevKeyRef = useRef(layoutKey)
  const modelKey = useRef(layoutKey)
  if (prevKeyRef.current !== layoutKey) {
    prevKeyRef.current = layoutKey
    modelKey.current = layoutKey
  }

  // Build model — only rebuild when tabs actually change
  const model = useMemo(() => {
    const layout = workspace?.layout ?? EMPTY_LAYOUT
    try {
      return Model.fromJson(layout)
    } catch {
      return Model.fromJson(EMPTY_LAYOUT)
    }
  }, [modelKey.current])

  const handleModelChange = useCallback((m: Model) => {
    if (!workspace) return
    updateWorkspaceLayout(workspace.id, m.toJson())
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

  // NOW we can do conditional render after all hooks
  if (!workspace) {
    return (
      <div className="flex-1 bg-[#0F1117] flex items-center justify-center">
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
        classNameMapper={(className) =>
          className.replace('flexlayout__', 'fl__')
        }
      />
    </div>
  )
}
