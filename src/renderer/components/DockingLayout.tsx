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

  // Prevent the roundtrip loop: onModelChange → store update → layoutKey change → model rebuild → flicker
  // lastSavedLayoutRef is set BEFORE the store update so useMemo can detect own-roundtrip changes.
  const lastSavedLayoutRef = useRef<string | null>(null)
  const stableModelRef = useRef<Model | null>(null)

  const layoutKey = JSON.stringify(workspace?.layout)

  const model = useMemo(() => {
    if (!workspace) return null
    // If this layoutKey change came from our own onModelChange, reuse the existing model object
    if (layoutKey === lastSavedLayoutRef.current && stableModelRef.current) {
      return stableModelRef.current
    }
    lastSavedLayoutRef.current = layoutKey
    try {
      stableModelRef.current = Model.fromJson(workspace.layout)
    } catch {
      stableModelRef.current = Model.fromJson(EMPTY_LAYOUT)
    }
    return stableModelRef.current
  }, [layoutKey])

  const handleModelChange = useCallback((m: Model) => {
    if (!workspace) return
    const json = m.toJson()
    const key = JSON.stringify(json)
    if (key !== lastSavedLayoutRef.current) {
      // Mark before store update so the resulting layoutKey change is recognised as own-roundtrip
      lastSavedLayoutRef.current = key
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
      <div style={{ position: 'absolute', inset: 0, background: 'var(--color-base)' }} className="flex items-center justify-center">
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
      background: 'var(--color-base)',
    }}>
      <Layout
        model={model}
        factory={factory}
        onModelChange={handleModelChange}
      />
    </div>
  )
}
