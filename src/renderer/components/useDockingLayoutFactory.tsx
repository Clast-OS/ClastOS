import { useCallback } from 'react'
import { TabNode } from 'flexlayout-react'
import { getPlotRegistration } from '../plots'
import type { PlotComponentProps } from '../plots/types'

export function useDockingLayoutFactory() {
  return useCallback((node: TabNode) => {
    const plotType = node.getComponent() ?? ''
    const config = node.getConfig()
    const registration = getPlotRegistration(plotType)
    if (!registration) {
      return <div className="flex h-full items-center justify-center text-sm text-slate-500">Unknown plot type: {plotType}</div>
    }
    const PlotComponent = registration.component as React.ComponentType<PlotComponentProps & { isVisible?: boolean; layoutNode?: TabNode }>
    return <PlotComponent documentId={node.getId()} config={config ?? {}} onConfigChange={() => {}} isVisible={node.isVisible()} layoutNode={node} />
  }, [])
}
