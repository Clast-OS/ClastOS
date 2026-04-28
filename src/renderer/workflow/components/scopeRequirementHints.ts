import type { UserNodeRecord } from '../../features/user-nodes/types'
import { isUserNodeType } from '../nodes/userNode'
import type { ScopeRequirement } from '../contracts/scopeV1'
import type { WorkflowEdge, WorkflowNode } from '../types'
import type { WorkflowNodeRegistration } from '../nodes/types'

type GetRegistration = (type: string) => WorkflowNodeRegistration | undefined

export function downstreamRequirements(
  edges: WorkflowEdge[],
  nodes: WorkflowNode[],
  sourceNodeId: string,
  userNodes: UserNodeRecord[],
  getNodeByType: GetRegistration,
): ScopeRequirement[] {
  const requirements: ScopeRequirement[] = []
  for (const edge of edges.filter((item) => item.sourceNodeId === sourceNodeId)) {
    const node = nodes.find((item) => item.id === edge.targetNodeId)
    if (!node) continue
    requirements.push(...registrationRequirements(getNodeByType(node.type)))
    requirements.push(...userNodeRequirements(node.type, userNodes))
  }
  return uniqueRequirements(requirements)
}

export function userNodeRequirements(type: string, nodes: UserNodeRecord[]): ScopeRequirement[] {
  if (!isUserNodeType(type)) return []
  const nodeId = type.slice('user_node:'.length)
  const node = nodes.find((item) => item.id === nodeId)
  if (!node) return []
  return node.inputs.flatMap((input) => {
    if (input.type !== 'Curve') return []
    return [
      ...input.requirements.measurements.map((value) => req('measurement', value)),
      ...input.requirements.curve_names.map((value) => req('mnemonic', value)),
    ]
  })
}

export function uniqueRequirements(items: ScopeRequirement[]): ScopeRequirement[] {
  const seen = new Set<string>()
  return items.filter((item) => {
    const key = `${item.axis}:${item.value.toLowerCase()}`
    if (!item.value || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function registrationRequirements(reg: WorkflowNodeRegistration | undefined): ScopeRequirement[] {
  return (reg?.scopeHints?.requiredMeasurements ?? []).map((value) => ({
    axis: 'measurement',
    value,
    source: 'vshale_hint',
  }))
}

function req(axis: ScopeRequirement['axis'], value: string): ScopeRequirement {
  return { axis, value, source: 'user_node_hint' }
}
