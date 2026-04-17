// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import WorkflowProperties from './WorkflowProperties'
import { usePropertiesStore } from '../../stores/propertiesStore'
import { useWorkflowStore } from '../../stores/workflowStore'
import { useProjectStore } from '../../shared/stores/projectStore'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

describe('WorkflowProperties', () => {
  it('rerenders when the selected workflow node config changes', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    usePropertiesStore.setState({ context: null })
    useProjectStore.setState({ wells: [] })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    usePropertiesStore.getState().setContext({ type: 'workflow_node', workflowId, nodeId })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<WorkflowProperties />))
    const selects = () => Array.from(host.querySelectorAll('select')) as HTMLSelectElement[]
    expect(selects()[1]?.value).toBe('p5')
    act(() => {
      useWorkflowStore.getState().updateNodeConfig(workflowId, nodeId, {
        ...useWorkflowStore.getState().getNode(workflowId, nodeId)?.config,
        gr_min_source: 'mean',
      })
    })
    expect(selects()[1]?.value).toBe('mean')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('shows a save tab for vshale output configuration', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    usePropertiesStore.setState({ context: null })
    useProjectStore.setState({
      wells: [{ well_id: 'well_1', well_name: 'Well 1', datasets: [{ id: 'dataset_1', name: 'FINAL', dataset_type: 'log', curves: [] }] }],
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    usePropertiesStore.getState().setContext({ type: 'workflow_node', workflowId, nodeId })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<WorkflowProperties />))
    expect(host.textContent).toContain('Models')
    expect(host.textContent).toContain('Config')
    const saveButton = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Config')
    act(() => saveButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect(host.textContent).toContain('Curve name')
    expect(host.textContent).toContain('Existing dataset')
    expect((host.querySelector('input[placeholder="Vsh_GR"]') as HTMLInputElement | null)?.value).toBe('Vsh_GR')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })

  it('shows the default Vsh_GR name even for legacy vshale nodes without curveName', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    usePropertiesStore.setState({ context: null })
    useProjectStore.setState({
      wells: [{ well_id: 'well_1', well_name: 'Well 1', datasets: [{ id: 'dataset_1', name: 'FINAL', dataset_type: 'log', curves: [] }] }],
    })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    const nodeId = state.addNode(workflowId, 'vshale', { x: 0, y: 0 })
    const node = useWorkflowStore.getState().getNode(workflowId, nodeId)
    useWorkflowStore.getState().updateNodeConfig(workflowId, nodeId, {
      ...(node?.config ?? {}),
      curveName: undefined,
      writeEnabled: undefined,
    })
    usePropertiesStore.getState().setContext({ type: 'workflow_node', workflowId, nodeId })
    const host = document.createElement('div')
    const root = createRoot(host)
    document.body.appendChild(host)
    act(() => root.render(<WorkflowProperties />))
    const saveButton = Array.from(host.querySelectorAll('button')).find((button) => button.textContent === 'Config')
    act(() => saveButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })))
    expect((host.querySelector('input[placeholder="Vsh_GR"]') as HTMLInputElement | null)?.value).toBe('Vsh_GR')
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
})
