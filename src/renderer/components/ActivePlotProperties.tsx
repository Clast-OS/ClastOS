import { getPlotRegistration } from '../plots'
import { usePlotInstanceStore } from '../stores/plotInstanceStore'
import { useWorkspaceStore } from '../stores/workspaceStore'
import { getActiveWorkspaceTab } from './activeWorkspaceTab'

export default function ActivePlotProperties() {
  const layout = useWorkspaceStore(
    (s) => s.workspaces.find((w) => w.id === s.activeWorkspaceId)?.layout,
  )
  const activeTab = getActiveWorkspaceTab(layout)
  const instance = usePlotInstanceStore((s) =>
    activeTab ? s.instances[activeTab.documentId] : undefined,
  )

  if (!activeTab) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Open a plot or select an item to see its properties.
      </div>
    )
  }

  const registration = getPlotRegistration(activeTab.component)
  if (!registration) {
    return (
      <div className="flex items-center justify-center h-full text-slate-600 text-xs px-4 text-center">
        Properties are unavailable for this tab.
      </div>
    )
  }

  const tabConfig = activeTab.config
  const currentConfig = tabConfig && typeof tabConfig === 'object'
    ? { ...tabConfig, ...(instance?.config && typeof instance.config === 'object' ? instance.config : {}) }
    : instance?.config ?? tabConfig ?? {}
  const handleConfigChange = (nextConfig: unknown) => {
    const mergedConfig = currentConfig && typeof currentConfig === 'object' && nextConfig && typeof nextConfig === 'object'
      ? { ...currentConfig, ...nextConfig }
      : nextConfig
    const plotInstances = usePlotInstanceStore.getState()
    if (!instance) plotInstances.initInstance(activeTab.documentId, activeTab.component, currentConfig)
    plotInstances.updateInstance(activeTab.documentId, { config: mergedConfig })
    useWorkspaceStore.getState().updatePlotInWorkspace(activeTab.documentId, { config: mergedConfig })
  }
  const PropertiesComponent = registration.propertiesComponent
  return (
    <PropertiesComponent
      key={activeTab.documentId}
      documentId={activeTab.documentId}
      config={currentConfig}
      onConfigChange={handleConfigChange}
    />
  )
}
