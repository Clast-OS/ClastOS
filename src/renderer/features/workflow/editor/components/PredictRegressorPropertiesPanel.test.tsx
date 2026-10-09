// @vitest-environment jsdom
import { act } from 'react'
import ReactDOMClient from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent } from '../../../../test-utils'
import { useWorkflowStore } from '../../store'
import { PredictRegressorPropertiesPanel } from './PredictRegressorPropertiesPanel'

const fetchSavedModels = vi.fn()
vi.mock('../modelLibrary', () => ({
  fetchSavedModels: () => fetchSavedModels(),
  saveSavedModel: vi.fn(),
  deleteSavedModel: vi.fn(),
}))

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

const renderPanel = async (workflowId: string, nodeId: string) => {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = ReactDOMClient.createRoot(container)
  const Harness = ({ workflowId: id, nodeId: nid }: { workflowId: string; nodeId: string }) => {
    const config = useWorkflowStore((s) => s.getWorkflow(id)?.nodes.find((node) => node.id === nid)?.config) ?? {}
    return <PredictRegressorPropertiesPanel workflowId={id} nodeId={nid} config={config} />
  }
  await act(async () => {
    root.render(<Harness workflowId={workflowId} nodeId={nodeId} />)
  })
  return { container }
}

describe('PredictRegressorPropertiesPanel', () => {
  beforeEach(() => {
    fetchSavedModels.mockReset()
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('loads saved models and writes the picked model id into node config', async () => {
    fetchSavedModels.mockResolvedValue([
      {
        model_id: 'm-1',
        name: 'DT model',
        algorithm: 'extratrees',
        target: 'DT',
        summary_json: null,
        created_at: null,
        updated_at: null,
      },
    ])
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Workflow 1')
    const nodeId = store.addNode(workflowId, 'ml_predict', { x: 0, y: 0 })

    const { container } = await renderPanel(workflowId, nodeId)
    await act(flush)

    const select = container.querySelector('select') as HTMLSelectElement
    expect(select.value).toBe('wire')
    await act(async () => {
      fireEvent.change(select, { target: { value: 'saved' } })
    })
    await act(flush)
    await act(flush)

    const modelSelect = Array.from(container.querySelectorAll('select')).find(
      (item) => item !== select,
    ) as HTMLSelectElement
    expect(modelSelect).toBeTruthy()
    expect(modelSelect.textContent).toContain('DT model')

    fireEvent.change(modelSelect, { target: { value: 'm-1' } })

    const node = useWorkflowStore.getState().getWorkflow(workflowId)?.nodes.find((item) => item.id === nodeId)
    expect(node?.config.modelSource).toBe('saved')
    expect(node?.config.savedModelId).toBe('m-1')
  })

  it('warns when the run succeeded but saving was disabled', async () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Workflow 1')
    const nodeId = store.addNode(workflowId, 'ml_predict', { x: 0, y: 0 })
    useWorkflowStore.getState().applyNodeExecutionResult(workflowId, nodeId, {
      result: {},
      summary: { predicted_curve: 'DT_PRED', sample_count: 10, saved_to_database: false },
    })

    const { container } = await renderPanel(workflowId, nodeId)
    await act(flush)

    expect(container.textContent).toContain('not saved')
    expect(container.textContent).toContain('Save tab')
  })

  it('reassures when scope comes only through the Train model wire', async () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Workflow 1')
    const scopeId = store.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const trainId = store.addNode(workflowId, 'ml_train_regressor', { x: 120, y: 0 })
    const predictId = store.addNode(workflowId, 'ml_predict', { x: 240, y: 0 })
    store.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: trainId, targetPortId: 'scope' })
    store.addEdge(workflowId, { sourceNodeId: trainId, sourcePortId: 'model', targetNodeId: predictId, targetPortId: 'model' })
    useWorkflowStore.getState().applyNodeExecutionResult(workflowId, trainId, {
      model: { algorithm: 'extratrees', target: 'DT', feature_names: [] },
      summary: {},
    })

    const { container } = await renderPanel(workflowId, predictId)
    await act(flush)

    expect(container.textContent).toContain('reuses the Train node')
  })

  it('warns when the connected Scope resolved no curves', async () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Workflow 1')
    const scopeId = store.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const predictId = store.addNode(workflowId, 'ml_predict', { x: 240, y: 0 })
    store.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: predictId, targetPortId: 'scope' })
    useWorkflowStore.getState().applyNodeExecutionResult(workflowId, scopeId, {
      wells: [],
      scope: { resolved: [] },
    })

    const { container } = await renderPanel(workflowId, predictId)
    await act(flush)

    expect(container.textContent).toContain('resolved no curves')
  })

  it('reports the written curve when saving succeeds', async () => {
    const store = useWorkflowStore.getState()
    const workflowId = store.createWorkflow('Workflow 1')
    const nodeId = store.addNode(workflowId, 'ml_predict', { x: 0, y: 0 })
    useWorkflowStore.getState().applyNodeExecutionResult(workflowId, nodeId, {
      result: {},
      summary: { predicted_curve: 'DT_PRED', sample_count: 10, saved_to_database: true, predicted_wells: ['B-1'] },
    })

    const { container } = await renderPanel(workflowId, nodeId)
    await act(flush)

    expect(container.textContent).toContain('Wrote DT_PRED over 10 samples in B-1')
  })
})
