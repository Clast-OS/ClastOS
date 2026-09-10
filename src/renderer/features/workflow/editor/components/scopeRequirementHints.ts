import type { UserNodeRecord } from '../../../user-nodes/types'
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
    requirements.push(...registrationRequirements(getNodeByType(node.type), node))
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

function registrationRequirements(reg: WorkflowNodeRegistration | undefined, node: WorkflowNode): ScopeRequirement[] {
  const configured = configuredFeatureRequirements(node.config)
  if (configured.length > 0) return configured
  const values = reg?.scopeHints?.requiredMeasurements ?? []
  const source = reg?.category === 'Machine Learning' ? 'ml_hint' : 'vshale_hint'
  return values.map((value) => ({
    axis: 'measurement',
    value,
    source,
  }))
}

function req(axis: ScopeRequirement['axis'], value: string): ScopeRequirement {
  return { axis, value, source: 'user_node_hint' }
}

function configuredFeatureRequirements(config: Record<string, unknown>): ScopeRequirement[] {
  const raw = config.featureMeasurements
  if (typeof raw !== 'string') return []
  return raw.split(',').map((item) => item.trim()).filter(Boolean).map((value) => {
    const [prefix, term] = value.includes(':') ? value.split(':', 2) : ['', value]
    const axis = prefix === 'mnemonic' || (!prefix && !term.includes('_')) ? 'mnemonic' : 'measurement'
    return { axis, value: term, source: 'ml_hint' }
  })
}
