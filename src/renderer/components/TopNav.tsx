import { useCallback } from 'react'
import { useWorkspaceStore } from '../stores/workspaceStore'
import TopNavPlotMenu from './TopNavPlotMenu'

export default function TopNav() {
  const openPlotInWorkspace = useWorkspaceStore((state) => state.openPlotInWorkspace)
  const workspaces = useWorkspaceStore((state) => state.workspaces)
  const createWorkspace = useWorkspaceStore((state) => state.createWorkspace)

  const openFromMenu = useCallback((plotType: string) => {
    if (workspaces.length === 0) createWorkspace('Pane 1')
    openPlotInWorkspace(plotType)
  }, [createWorkspace, openPlotInWorkspace, workspaces.length])

  return (
    <div className="flex items-center gap-6">
      <TopNavPlotMenu onOpenPlot={openFromMenu} />
      <button
        type="button"
        onClick={() => openFromMenu('workflow')}
        className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text-primary"
      >
        Workflow
      </button>
      <button
        type="button"
        onClick={() => openFromMenu('user_nodes')}
        className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text-primary"
      >
        User Nodes
      </button>
      <button
        type="button"
        onClick={() => openFromMenu('depth_align')}
        className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text-primary"
      >
        Depth Alignment
      </button>
    </div>
  )
}
