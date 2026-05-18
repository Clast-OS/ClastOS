import { getActiveWorkspaceTab } from '../../../components/activeWorkspaceTab'
import type { AppView } from '../../../shared/stores/appStore'
import { usePlotInstanceStore } from '../../../stores/plotInstanceStore'
import { useWorkspaceStore } from '../../../stores/workspaceStore'

const VIEW_BY_COMPONENT: Record<string, AppView> = {
  well_canvas: 'wellCanvas',
  crossplot: 'analysis',
  workflow: 'workflow',
  user_nodes: 'analysis',
}

export const getActiveWorkspaceContext = () => {
  const workspace = useWorkspaceStore.getState()
  const layout = workspace.workspaces.find((item) => item.id === workspace.activeWorkspaceId)?.layout
  const activeTab = getActiveWorkspaceTab(layout)
  const instance = activeTab
    ? usePlotInstanceStore.getState().instances[activeTab.documentId]
    : null
  const config = (instance?.config ?? null) as { workflowId?: string } | null
  return {
    activeTab,
    activeView: activeTab ? (VIEW_BY_COMPONENT[activeTab.component] ?? null) : null,
    activeCanvasId: activeTab?.component === 'well_canvas' ? (instance?.canvasId ?? null) : null,
    activeWorkflowId: activeTab?.component === 'workflow' ? (config?.workflowId ?? null) : null,
  }
}
