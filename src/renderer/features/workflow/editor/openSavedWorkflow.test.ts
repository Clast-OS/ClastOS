import { describe, expect, it, vi } from 'vitest'
import { BackendRequestError } from '../../../lib/backendErrors'
import { openSavedWorkflow } from './openSavedWorkflow'

let fetchSavedWorkflowImpl: (workflowId: string) => Promise<unknown> = async () => {
  throw new Error('fetchSavedWorkflowImpl not set')
}

vi.mock('./workflowLibrary', () => ({
  fetchSavedWorkflow: (workflowId: string) => fetchSavedWorkflowImpl(workflowId),
}))

function createDeps() {
  return {
    openPlotInWorkspace: vi.fn(),
    refreshProjectBrowser: vi.fn(async () => undefined),
    setActiveWorkflow: vi.fn(),
    setCurrentView: vi.fn(),
    setSelectedNode: vi.fn(),
    upsertWorkflow: vi.fn(),
  }
}

describe('openSavedWorkflow', () => {
  it('opens a saved workflow when the backend record exists', async () => {
    fetchSavedWorkflowImpl = async () => ({ id: 'wf-1', name: 'Workflow A', nodes: [], edges: [] })
    const deps = createDeps()
    const status = await openSavedWorkflow({ workflow_id: 'wf-1', name: 'Workflow A' }, deps)
    expect(status).toBe('opened')
    expect(deps.upsertWorkflow).toHaveBeenCalledWith({ id: 'wf-1', name: 'Workflow A', nodes: [], edges: [] })
    expect(deps.setActiveWorkflow).toHaveBeenCalledWith('wf-1')
    expect(deps.setSelectedNode).toHaveBeenCalledWith('workflow-wf-1')
    expect(deps.setCurrentView).toHaveBeenCalledWith('workflow')
    expect(deps.openPlotInWorkspace).toHaveBeenCalledWith('workflow', {
      name: 'Workflow A',
      config: { workflowId: 'wf-1' },
    })
    expect(deps.refreshProjectBrowser).not.toHaveBeenCalled()
  })

  it('refreshes the browser when a saved workflow has gone missing', async () => {
    fetchSavedWorkflowImpl = async () => {
      throw new BackendRequestError('Not Found', 404)
    }
    const deps = createDeps()
    const status = await openSavedWorkflow({ workflow_id: 'wf-1', name: 'Workflow A' }, deps)
    expect(status).toBe('missing')
    expect(deps.refreshProjectBrowser).toHaveBeenCalledWith({ invalidateCanvas: false })
    expect(deps.upsertWorkflow).not.toHaveBeenCalled()
    expect(deps.openPlotInWorkspace).not.toHaveBeenCalled()
  })
})
