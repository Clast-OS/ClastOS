import { useWorkspaceStore } from '../stores/workspaceStore'
import { useAppStore } from '../shared/stores/appStore'
import ProjectBrowserDock from './ProjectBrowserDock'
import PropertiesDock from './PropertiesDock'
import WorkspaceTabs from './WorkspaceTabs'
import DockingLayout from './DockingLayout'
import TopNav from './TopNav'
import TopActions from './TopActions'
import { AgentPanel } from '../features/agent/components/AgentPanel'
import StatusBar from '../features/app/components/StatusBar'
import { ImportWizardPanel } from '../features/import-wizard'
import { LoadingPanel } from '../features/loading/components/LoadingPanel'
import SettingsView from '../views/SettingsView'

export default function AppShell() {
  const currentView = useAppStore((s) => s.currentView)
  const explorerWidth = useWorkspaceStore((s) => s.explorerWidth)
  const propertiesWidth = useWorkspaceStore((s) => s.propertiesWidth)
  const explorerCollapsed = useWorkspaceStore((s) => s.explorerCollapsed)
  const propertiesCollapsed = useWorkspaceStore((s) => s.propertiesCollapsed)
  const toggleExplorer = useWorkspaceStore((s) => s.toggleExplorer)
  const toggleProperties = useWorkspaceStore((s) => s.toggleProperties)
  const setExplorerWidth = useWorkspaceStore((s) => s.setExplorerWidth)
  const setPropertiesWidth = useWorkspaceStore((s) => s.setPropertiesWidth)
  const showSettings = currentView === 'settings'

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-[#0F1117] text-white font-inter">
      <div className="flex items-center h-[40px] w-full bg-[#0F1117] border-b border-[#1E2530] px-3 shrink-0">
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-5 h-5 bg-[#3B82F6] rounded-[4px] flex items-center justify-center shrink-0">
            <span className="text-[12px] font-bold text-white font-inter">C</span>
          </div>
          <span className="text-[13px] font-bold text-[#F0F4F8] tracking-tight font-inter">
            Clast<span className="text-[#3B82F6]">OS</span>
          </span>
        </div>
        <div className="flex-1 flex items-center justify-center gap-6">
          <TopNav />
        </div>
        <div className="flex items-center gap-1 w-[140px] justify-end shrink-0">
          <TopActions />
        </div>
      </div>
      <div className="flex flex-1 overflow-hidden">
        {!showSettings ? <ProjectBrowserDock
          width={explorerWidth}
          collapsed={explorerCollapsed}
          onToggle={toggleExplorer}
          onResize={setExplorerWidth}
        /> : null}
        <div className="flex flex-col flex-1 overflow-hidden">
          {!showSettings ? <div className="shrink-0 bg-[#0D1117] border-b border-[#1E2530]"><WorkspaceTabs /></div> : null}
          <div className="relative flex-1 overflow-hidden">
            {showSettings ? <SettingsView /> : <DockingLayout />}
            <AgentPanel />
            <ImportWizardPanel />
            <LoadingPanel />
          </div>
        </div>
        {!showSettings ? <PropertiesDock
          width={propertiesWidth}
          collapsed={propertiesCollapsed}
          onToggle={toggleProperties}
          onResize={setPropertiesWidth}
        /> : null}
      </div>
      <StatusBar />
    </div>
  )
}
