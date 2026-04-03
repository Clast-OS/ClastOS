import { useWorkspaceStore } from '../stores/workspaceStore'
import ProjectBrowserDock from './ProjectBrowserDock'
import PropertiesDock from './PropertiesDock'
import WorkspaceTabs from './WorkspaceTabs'
import DockingLayout from './DockingLayout'
import Toolbar from '../features/app/components/Toolbar'
import StatusBar from '../features/app/components/StatusBar'
import { LoadingPanel } from '../features/loading/components/LoadingPanel'

export default function AppShell() {
  const explorerWidth = useWorkspaceStore((s) => s.explorerWidth)
  const propertiesWidth = useWorkspaceStore((s) => s.propertiesWidth)
  const explorerCollapsed = useWorkspaceStore((s) => s.explorerCollapsed)
  const propertiesCollapsed = useWorkspaceStore((s) => s.propertiesCollapsed)
  const toggleExplorer = useWorkspaceStore((s) => s.toggleExplorer)
  const toggleProperties = useWorkspaceStore((s) => s.toggleProperties)
  const setExplorerWidth = useWorkspaceStore((s) => s.setExplorerWidth)
  const setPropertiesWidth = useWorkspaceStore((s) => s.setPropertiesWidth)

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#0F1117] text-white font-inter">
      <div className="flex h-[40px] w-full bg-[#0F1117] border-b border-[#1E2530] shrink-0">
        <Toolbar />
        <WorkspaceTabs />
      </div>
      <div className="flex flex-1 overflow-hidden">
        <ProjectBrowserDock
          width={explorerWidth}
          collapsed={explorerCollapsed}
          onToggle={toggleExplorer}
          onResize={setExplorerWidth}
        />
        <div className="flex-1 overflow-hidden relative">
          <DockingLayout />
          <LoadingPanel />
        </div>
        <PropertiesDock
          width={propertiesWidth}
          collapsed={propertiesCollapsed}
          onToggle={toggleProperties}
          onResize={setPropertiesWidth}
        />
      </div>
      <StatusBar />
    </div>
  )
}
