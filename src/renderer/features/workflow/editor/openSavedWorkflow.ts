import { BackendRequestError } from '../../../lib/backendErrors'
import type { AppView } from '../../../shared/stores/appStore'
import type { Workflow } from './types'
import { fetchSavedWorkflow } from './workflowLibrary'

type RefreshProjectBrowser = (options?: { invalidateCanvas?: boolean }) => Promise<void>
type OpenPlotInWorkspace = (
  plotType: string,
  options?: { name?: string; config?: Record<string, unknown> },
) => void

interface SavedWorkflowRecord {
  workflow_id: string
  name: string
}

interface OpenSavedWorkflowDeps {
  openPlotInWorkspace: OpenPlotInWorkspace
  refreshProjectBrowser: RefreshProjectBrowser
  setActiveWorkflow: (id: string | null) => void
  setCurrentView: (view: AppView) => void
  setSelectedNode: (value: string) => void
  upsertWorkflow: (workflow: Workflow) => void
}

export async function openSavedWorkflow(
  workflow: SavedWorkflowRecord,
  deps: OpenSavedWorkflowDeps,
): Promise<'opened' | 'missing'> {
  try {
    const saved = await fetchSavedWorkflow(workflow.workflow_id)
    deps.upsertWorkflow(saved)
    deps.setActiveWorkflow(saved.id)
    deps.setSelectedNode(`workflow-${workflow.workflow_id}`)
    deps.setCurrentView('workflow')
    deps.openPlotInWorkspace('workflow', {
      name: workflow.name,
      config: { workflowId: workflow.workflow_id },
    })
    return 'opened'
  } catch (error) {
    if (!(error instanceof BackendRequestError) || error.status !== 404) throw error
    await deps.refreshProjectBrowser({ invalidateCanvas: false })
    return 'missing'
  }
}
