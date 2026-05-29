import type { Workflow, WorkflowNode } from '../../workflow/types'

export const downstreamIds = (workflow: Workflow, nodeId: string) => {
  const visited = new Set<string>()
  const queue = [nodeId]
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) continue
    workflow.edges.filter((edge) => edge.sourceNodeId === current).forEach((edge) => {
      if (visited.has(edge.targetNodeId)) return
      visited.add(edge.targetNodeId)
      queue.push(edge.targetNodeId)
    })
  }
  return visited
}

export const getTopologicalOrder = (workflow: Workflow): WorkflowNode[] => {
  const incoming: Record<string, number> = {}
  const adjacency: Record<string, string[]> = {}
  workflow.nodes.forEach((node) => { incoming[node.id] = 0; adjacency[node.id] = [] })
  workflow.edges.forEach((edge) => {
    incoming[edge.targetNodeId] = (incoming[edge.targetNodeId] ?? 0) + 1
    adjacency[edge.sourceNodeId] = [...(adjacency[edge.sourceNodeId] ?? []), edge.targetNodeId]
  })
  const queue = workflow.nodes.filter((node) => incoming[node.id] === 0).map((node) => node.id)
  const order: WorkflowNode[] = []
  while (queue.length > 0) {
    const nodeId = queue.shift()
    if (!nodeId) continue
    const node = workflow.nodes.find((entry) => entry.id === nodeId)
    if (node) order.push(node)
    adjacency[nodeId]?.forEach((targetId) => { incoming[targetId] -= 1; if (incoming[targetId] === 0) queue.push(targetId) })
  }
  const included = new Set(order.map((node) => node.id))
  return [...order, ...workflow.nodes.filter((node) => !included.has(node.id))]
}
