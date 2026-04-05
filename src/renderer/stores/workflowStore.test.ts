// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { useWorkflowStore } from './workflowStore'

describe('workflowStore', () => {
  it('defaults new nodes to eager execution and overwrite output mode', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Test')
    const nodeId = state.addNode(workflowId, 'crossplot', { x: 100, y: 100 })
    const node = useWorkflowStore.getState().getNode(workflowId, nodeId)
    expect(node?.executionMode).toBe('eager')
    expect(node?.outputConfig.onConflict).toBe('overwrite')
  })

  it('returns nodes in topological order', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Graph')
    const nodeA = state.addNode(workflowId, 'crossplot', { x: 0, y: 0 })
    const nodeB = state.addNode(workflowId, 'crossplot', { x: 1, y: 0 })
    const nodeC = state.addNode(workflowId, 'crossplot', { x: 2, y: 0 })
    state.addEdge(workflowId, { sourceNodeId: nodeA, sourcePortId: 'a', targetNodeId: nodeB, targetPortId: 'b' })
    state.addEdge(workflowId, { sourceNodeId: nodeB, sourcePortId: 'b', targetNodeId: nodeC, targetPortId: 'c' })
    expect(state.getTopologicalOrder(workflowId).map((node) => node.id)).toEqual([nodeA, nodeB, nodeC])
  })

  it('inherits the last selected node width for new nodes', () => {
    useWorkflowStore.setState({ workflows: [], activeWorkflowId: null })
    const state = useWorkflowStore.getState()
    const workflowId = state.createWorkflow('Sizing')
    const firstNode = state.addNode(workflowId, 'crossplot', { x: 0, y: 0 })
    state.setNodeWidthPercent(workflowId, firstNode, 30)
    const secondNode = state.addNode(workflowId, 'crossplot', { x: 1, y: 0 })
    expect(state.getNode(workflowId, secondNode)?.widthPercent).toBe(30)
  })
})
