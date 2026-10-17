import ActivePlotProperties from './ActivePlotProperties'
import { usePropertiesStore } from '../stores/propertiesStore'
import { PropertiesRouter } from '../properties/PropertiesRouter'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { getActiveWorkspaceTab } from './activeWorkspaceTab'
import { useEffect, useRef } from 'react'

export default function PropertiesDockContent() {
  const context = usePropertiesStore(s => s.context)
  const clearContext = usePropertiesStore(s => s.clearContext)
  const layout = useWorkspaceStore(s => s.workspaces.find(w => w.id === s.activeWorkspaceId)?.layout)
  const activeTab = getActiveWorkspaceTab(layout)
  const isPlotTab = !!activeTab && !!activeTab.component

  const prevTabId = useRef<string | null>(null)
  useEffect(() => {
    const cur = activeTab?.documentId ?? null
    if (cur && cur !== prevTabId.current && isPlotTab && context) {
      clearContext()
    }
    prevTabId.current = cur
  }, [activeTab?.documentId, isPlotTab, context, clearContext])

  if (context) return <PropertiesRouter context={context} />
  if (isPlotTab) return <ActivePlotProperties />
  return (
    <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
      Open a plot or select an item to see its properties.
    </div>
  )
}
