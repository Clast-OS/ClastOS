// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { useWorkflowStore } from './workflowStore'

describe('workflowStore', () => {
  it('auto-numbers new workflows when no name is given', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const firstId = state.createWorkflow()
    expect(state.getWorkflow(firstId)?.name).toBe('Workflow 1')
    const secondId = state.createWorkflow()
    expect(state.getWorkflow(secondId)?.name).toBe('Workflow 2')
    const thirdId = state.createWorkflow()
    expect(state.getWorkflow(thirdId)?.name).toBe('Workflow 3')
  })

  it('reuses the lowest available workflow number', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    state.createWorkflow('Workflow 1')
    state.createWorkflow('Workflow 2')
    state.createWorkflow('Workflow 4')
    const filledId = state.createWorkflow()
    expect(state.getWorkflow(filledId)?.name).toBe('Workflow 3')
  })

  it('keeps an explicitly provided name untouched', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const explicitId = state.createWorkflow('Vshale QC')
    expect(state.getWorkflow(explicitId)?.name).toBe('Vshale QC')
  })

  it('ignores blank names and falls back to auto-numbering', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    state.createWorkflow('Workflow 1')
    const blankId = state.createWorkflow('   ')
    expect(state.getWorkflow(blankId)?.name).toBe('Workflow 2')
  })
  it('defaults new nodes to eager execution and overwrite output mode', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Test')
    const nodeId = state.addNode(workflowId, 'scope', { x: 100, y: 100 })
    const node = useWorkflowStore.getState().getNode(workflowId, nodeId)
    expect(node?.executionMode).toBe('eager')
    expect(node?.outputConfig.onConflict).toBe('overwrite')
  })

  it('defaults vshale nodes to the Vsh_GR curve name', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Vshale')
    const nodeId = state.addNode(workflowId, 'vshale', { x: 100, y: 100 })
    expect(useWorkflowStore.getState().getNode(workflowId, nodeId)?.config.curveName).toBe('Vsh_GR')
  })

  it('uses the updated vshale display name for unlabeled nodes', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Vshale')
    const nodeId = state.addNode(workflowId, 'vshale', { x: 100, y: 100 })
    expect(useWorkflowStore.getState().getNode(workflowId, nodeId)?.type).toBe('vshale')
    expect(useWorkflowStore.getState().getNode(workflowId, nodeId)?.config.nodeLabel).toBe(undefined)
  })

  it('returns nodes in topological order', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Graph')
    const nodeA = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const nodeB = state.addNode(workflowId, 'scope', { x: 1, y: 0 })
    const nodeC = state.addNode(workflowId, 'scope', { x: 2, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: nodeA, sourcePortId: 'a', targetNodeId: nodeB, targetPortId: 'b' })
    state.addEdge(workflowId, { sourceNodeId: nodeB, sourcePortId: 'b', targetNodeId: nodeC, targetPortId: 'c' })
    expect(state.getTopologicalOrder(workflowId).map((node) => node.id)).toEqual([nodeA, nodeB, nodeC])
  })

  it('inherits the last selected node width for new nodes', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Sizing')
    const firstNode = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    state.setNodeWidthPx(workflowId, firstNode, 440)
    const secondNode = state.addNode(workflowId, 'scope', { x: 1, y: 0 })
    expect(state.getNode(workflowId, secondNode)?.widthPx).toBe(440)
  })

  it('applies execution results without marking downstream nodes stale', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Run')
    const scopeId = state.addNode(workflowId, 'scope', { x: 0, y: 0 })
    const vshaleId = state.addNode(workflowId, 'vshale', { x: 1, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: scopeId, sourcePortId: 'scope', targetNodeId: vshaleId, targetPortId: 'scope' })
    state.updateNodeStatus(workflowId, vshaleId, 'running')
    state.applyNodeExecutionResult(workflowId, scopeId, { scope: { resolved: [] } })
    expect(useWorkflowStore.getState().getNode(workflowId, vshaleId)?.status).toBe('running')
  })

  it('does not notify subscribers when setting the already-active workflow', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Workflow')
    state.setActiveWorkflow(workflowId)
    const listener = vi.fn()
    const unsubscribe = useWorkflowStore.subscribe(listener)

    state.setActiveWorkflow(workflowId)

    expect(listener).not.toHaveBeenCalled()
    unsubscribe()
  })
})
