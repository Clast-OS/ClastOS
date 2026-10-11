// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useNodePaletteStore } from '../nodePaletteStore'
import { useWorkflowStore } from '../../store'
import { quickAddNodeFromPalette } from '../pipelineTemplates'
import { WorkflowNodePalette } from './WorkflowNodePalette'

vi.mock('../../../user-nodes/api', () => ({
  listUserNodes: vi.fn(async () => []),
}))

vi.mock('../nodes', () => ({
  getNodesByCategory: () => ({
    'Machine Learning': [{
      type: 'ml_train_regressor',
      displayName: 'Train Regressor',
      icon: () => <span />,
      color: '#2D1B4E',
      category: 'Machine Learning',
    }, {
      type: 'ml_model_benchmark',
      displayName: 'Model Benchmark',
      icon: () => <span />,
      color: '#2D1B4E',
      category: 'Machine Learning',
    }],
  }),
}))

vi.mock('../pipelineTemplates', async (importOriginal) => {
  const original = await importOriginal<typeof import('../pipelineTemplates')>()
  return { ...original, quickAddNodeFromPalette: vi.fn(() => []) }
})

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('WorkflowNodePalette double-click', () => {
  afterEach(() => {
    document.body.innerHTML = ''
    useNodePaletteStore.setState({ assignments: {}, collapsedCategories: {}, customCategories: [] })
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    vi.mocked(quickAddNodeFromPalette).mockClear()
  })

  it('double-clicking Train Regressor quick-adds it with the pipeline', async () => {
    const workflowId = useWorkflowStore.getState().createWorkflow('Pipeline')
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(<WorkflowNodePalette workflowId={workflowId} />)
    })
    const item = [...host.querySelectorAll('div')].find((element) => element.textContent === 'Train Regressor')
    expect(item).toBeTruthy()
    await act(async () => {
      item?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    })
    expect(quickAddNodeFromPalette).toHaveBeenCalledWith(workflowId, 'ml_train_regressor')
    await act(async () => {
      root.unmount()
    })
  })

  it('double-clicking Model Benchmark quick-adds it with the pipeline', async () => {
    const workflowId = useWorkflowStore.getState().createWorkflow('Pipeline')
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    await act(async () => {
      root.render(<WorkflowNodePalette workflowId={workflowId} />)
    })
    const item = [...host.querySelectorAll('div')].find((element) => element.textContent === 'Model Benchmark')
    expect(item).toBeTruthy()
    await act(async () => {
      item?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    })
    expect(quickAddNodeFromPalette).toHaveBeenCalledWith(workflowId, 'ml_model_benchmark')
    await act(async () => {
      root.unmount()
    })
  })
})
