import { WellSourceNode } from './well_source'
import { VshaleLinearNode } from './vshale_linear'
import type { WorkflowNodeRegistration } from './types'

export const NODE_REGISTRY: WorkflowNodeRegistration[] = [
  WellSourceNode,
  VshaleLinearNode,
]

export function getNodeByType(type: string): WorkflowNodeRegistration | undefined {
  return NODE_REGISTRY.find(n => n.type === type)
}

export function getNodesByCategory(): Record<string, WorkflowNodeRegistration[]> {
  return NODE_REGISTRY.reduce((acc, node) => {
    const c = node.category
    if (!acc[c]) acc[c] = []
    acc[c].push(node)
    return acc
  }, {} as Record<string, WorkflowNodeRegistration[]>)
}
