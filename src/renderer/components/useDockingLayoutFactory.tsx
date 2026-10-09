import { useCallback } from 'react'
import { TabNode } from 'flexlayout-react'
import { getPlotRegistration } from '../plots'
import type { PlotComponentProps } from '../plots/types'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { usePlotInstanceStore } from '../stores/plotInstanceStore'

export function useDockingLayoutFactory() {
  return useCallback((node: TabNode) => {
    const plotType = node.getComponent() ?? ''
    const config = node.getConfig()
    const registration = getPlotRegistration(plotType)
    if (!registration) {
      return <div className="flex h-full items-center justify-center text-sm text-slate-500">Unknown plot type: {plotType}</div>
    }
    const documentId = node.getId()
    const PlotComponent = registration.component as React.ComponentType<PlotComponentProps & { isVisible?: boolean; layoutNode?: TabNode }>
    const handleConfigChange = (nextConfig: unknown) => {
      useWorkspaceStore.getState().updatePlotInWorkspace(documentId, { config: nextConfig })
      usePlotInstanceStore.getState().updateInstance(documentId, { config: nextConfig })
    }
    return <PlotComponent documentId={documentId} config={config ?? {}} onConfigChange={handleConfigChange} isVisible={node.isVisible()} layoutNode={node} />
  }, [])
}
