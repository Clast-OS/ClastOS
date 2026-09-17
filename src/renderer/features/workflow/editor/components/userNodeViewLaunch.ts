import type { UserNodeRecord } from '../../../user-nodes/types'
import { launchUserNodeCrossplots } from '../../../user-nodes/userNodeCrossplot'
import { launchUserNodeHistograms } from '../../../user-nodes/userNodeHistogram'
import { launchUserNodeWellCanvas } from '../../../user-nodes/userNodeWellCanvas'
import { useWorkflowStore } from '../../store'
import { workflowScopedLaunchRequest } from '../runUserNodeFromScope'
import type { WorkflowNode } from '../types'

type LaunchRequest = NonNullable<ReturnType<typeof workflowScopedLaunchRequest>> & { node: UserNodeRecord }
type LaunchResult = { canvasId: string } | { config: Record<string, unknown> } | null
interface LaunchDefinition {
  key: 'launchWellCanvas' | 'launchHistogram' | 'launchCrossplot'
  label: string
  requiredInputs: number
  launch: (request: LaunchRequest, node: WorkflowNode | undefined) => Promise<LaunchResult>
}

export const USER_NODE_VIEWS: readonly LaunchDefinition[] = [
  {
    key: 'launchWellCanvas', label: 'Well canvas', requiredInputs: 0,
    launch: async (request, node) => ({ canvasId: await launchUserNodeWellCanvas({ ...request, reuseCanvasId: node?.canvasId ?? null }) }),
  },
  {
    key: 'launchHistogram', label: 'Histogram', requiredInputs: 1,
    launch: async (request, node) => {
      const saved = node?.config.userNodeHistogramDocumentIds
      const reuseDocumentIds = Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : []
      const ids = await launchUserNodeHistograms({ ...request, reuseDocumentIds })
      return ids.length ? { config: { userNodeHistogramDocumentIds: ids } } : null
    },
  },
  {
    key: 'launchCrossplot', label: 'Crossplot', requiredInputs: 2,
    launch: async (request, node) => {
      const saved = node?.config.userNodeCrossplotDocumentId
      const reuseDocumentId = typeof saved === 'string' ? saved : null
      const id = await launchUserNodeCrossplots({ ...request, reuseDocumentId })
      return id ? { config: { userNodeCrossplotDocumentId: id } } : null
    },
  },
]

export type UserNodeViewKey = LaunchDefinition['key']

export function availableUserNodeViews(record: UserNodeRecord) {
  if (!record.outputs.some((output) => output.type === 'Curve')) return []
  const inputs = record.inputs.filter((input) => input.type === 'Curve' && record.params.some((param) => param.type === 'number' && param.scope === `input:${input.id}`))
  return USER_NODE_VIEWS.filter((view) => inputs.length >= view.requiredInputs)
}

export async function launchWorkflowUserNodeViews(workflowId: string, nodeId: string, record: UserNodeRecord | null, selected: readonly UserNodeViewKey[]) {
  for (const view of USER_NODE_VIEWS) {
    if (!selected.includes(view.key)) continue
    const request = workflowScopedLaunchRequest(workflowId, nodeId)
    if (!record || !request) throw new Error(`Could not build a ${view.key === 'launchWellCanvas' ? 'Well Canvas' : view.label} from this workflow node yet.`)
    const store = useWorkflowStore.getState()
    const result = await view.launch({ ...request, node: record }, store.getNode(workflowId, nodeId))
    if (!result) continue
    if ('canvasId' in result) {
      store.setNodeCanvasId(workflowId, nodeId, result.canvasId)
    } else {
      const node = useWorkflowStore.getState().getNode(workflowId, nodeId)
      if (node) store.updateNodeConfig(workflowId, nodeId, { ...node.config, ...result.config })
    }
  }
}
