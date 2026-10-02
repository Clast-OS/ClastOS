// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from 'vitest'
import { useWorkflowStore } from '../store'
import { openSavedModelWorkflow } from './openSavedModelWorkflow'

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('openSavedModelWorkflow', () => {
  beforeEach(() => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
  })

  it('creates a prewired Scope → Predict workflow with the saved model picked', async () => {
    const openPlotInWorkspace = vi.fn()
    const setCurrentView = vi.fn()

    const workflowId = openSavedModelWorkflow(
      { model_id: 'm-1', name: 'DT model', algorithm: 'extratrees', target: 'DT', summary_json: null, created_at: null, updated_at: null },
      { openPlotInWorkspace, setCurrentView },
    )
    await flush()

    const workflow = useWorkflowStore.getState().getWorkflow(workflowId)
    expect(workflow).toBeTruthy()
    expect(workflow?.name).toBe('DT model prediction')
    expect(workflow?.nodes.map((node) => node.type).sort()).toEqual(['ml_predict', 'scope'])
    const predict = workflow?.nodes.find((node) => node.type === 'ml_predict')
    expect(predict?.config.modelSource).toBe('saved')
    expect(predict?.config.savedModelId).toBe('m-1')
    const scope = workflow?.nodes.find((node) => node.type === 'scope')
    expect(workflow?.edges).toHaveLength(1)
    expect(workflow?.edges[0].sourceNodeId).toBe(scope?.id)
    expect(workflow?.edges[0].targetNodeId).toBe(predict?.id)
    expect(workflow?.edges[0].targetPortId).toBe('scope')
    expect(useWorkflowStore.getState().activeWorkflowId).toBe(workflowId)
    expect(setCurrentView).toHaveBeenCalledWith('workflow')
    expect(openPlotInWorkspace).toHaveBeenCalledWith('workflow', { name: 'DT model prediction', config: { workflowId } })
  })
})
