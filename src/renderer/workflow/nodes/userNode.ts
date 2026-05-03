import { FileCode2 } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

const PREFIX = 'user_node:'

export const isUserNodeType = (type: string) => type.startsWith(PREFIX)
export const userNodeType = (nodeId: string) => `${PREFIX}${nodeId}`

export function userNodeRegistration(type: string): WorkflowNodeRegistration | undefined {
  if (!isUserNodeType(type)) return undefined
  const nodeId = type.slice(PREFIX.length)
  return {
    type,
    displayName: 'User Node',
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
    defaultConfig: { userNodeId: nodeId, nodeLabel: `User Node ${nodeId}` },
    configFields: [],
    inputBindings: {},
    customization: { config: false, inputBinding: false, outputNaming: false },
    defaultCanvasTemplate: null,
  }
}
