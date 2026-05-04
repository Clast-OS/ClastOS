import { FileCode2 } from 'lucide-react'
import { getCachedUserNode } from '../../features/user-nodes/userNodeRegistryCache'
import { userNodeMethods, userNodeOutputs, userNodeParams } from '../components/userNodePropertiesModel'
import { defaultUserNodeLabel } from './userNodeLabel'
import type { WorkflowNodeRegistration } from './types'

const PREFIX = 'user_node:'

export const isUserNodeType = (type: string) => type.startsWith(PREFIX)
export const userNodeType = (nodeId: string) => `${PREFIX}${nodeId}`

export function userNodeRegistration(type: string): WorkflowNodeRegistration | undefined {
  if (!isUserNodeType(type)) return undefined
  const nodeId = type.slice(PREFIX.length)
  const record = getCachedUserNode(nodeId)
  const label = defaultUserNodeLabel(type)
  const hasCurveOutput = record ? userNodeOutputs(record).some((output) => output.type === 'Curve') : false
  const hasConfig = Boolean(record && (userNodeParams(record).length > 0 || userNodeMethods(record).length > 1))
  return {
    type,
    displayName: label,
    description: 'User-authored Python node registered through the Soul contract.',
    icon: FileCode2,
    category: 'Computation',
    kind: 'compute',
    color: 'var(--color-info)',
    inputs: [{ id: 'scope', name: 'Scope', type: 'scope', required: true, multiple: false }],
    outputs: [
      { id: 'result', name: 'Result', type: 'run_summary', required: false, multiple: false },
      { id: 'summary', name: 'Summary', type: 'run_summary', required: false, multiple: false },
    ],
    defaultConfig: { userNodeId: nodeId, nodeLabel: label },
    configFields: [],
    inputBindings: {},
    customization: { config: hasConfig, inputBinding: false, outputNaming: hasCurveOutput },
    defaultCanvasTemplate: null,
  }
}
