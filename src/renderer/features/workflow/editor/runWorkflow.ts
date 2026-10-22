import { fetchBackendJson } from '../../../lib/backendClient'
import { BackendRequestError } from '../../../lib/backendErrors'
import { useProjectStore } from '../../../shared/stores/projectStore'
import { useWorkflowStore } from '../store'
import type { OutputConfig } from './types'
import { getDefaultNodeConfig } from './nodes'
import { isUserNodeType } from './nodes/userNode'
import { refreshProjectBrowserAfterWorkflowRun } from './workflowPersistRefresh'
import { isWorkflowCrossplotViewType, launchWorkflowCrossplotNodes } from './workflowCrossplot'
import { isWorkflowDepthAlignViewType, launchWorkflowDepthAlignNodes } from './workflowDepthAlign'

interface WorkflowRunNodeRecord { node_id: string; status: 'idle' | 'done' | 'error'; outputs: Record<string, unknown>; error?: { message?: string } | null }
interface WorkflowRunRecord { nodes: WorkflowRunNodeRecord[] }
const isBackendRunnableType = (type: string) => (
  type === 'scope' || type === 'vshale' || type === 'phit' || type === 'physics_prior' || type === 'ml_pca' || type === 'ml_cluster_analysis' ||
  type === 'ml_train_regressor' || type === 'ml_predict' || type === 'acoustic_format' || type === 'acoustic_stc' || type === 'ml_qc_audit' || type === 'ml_model_benchmark' || isUserNodeType(type)
)
const DEFAULT_OUTPUT_CONFIG = { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' } as const
const normalizeNodeConfig = (type: string, config: Record<string, unknown>) => ({ ...getDefaultNodeConfig(type), ...config })
const normalizeOutputConfig = (config: OutputConfig | undefined) => ({ ...DEFAULT_OUTPUT_CONFIG, ...(config ?? {}) })
const toSpec = (workflowId: string, includeIds?: Set<string>) => {
  const workflow = useWorkflowStore.getState().getWorkflow(workflowId)
  if (!workflow) return null
  const nodes = workflow.nodes.filter((node) => isBackendRunnableType(node.type) && (!includeIds || includeIds.has(node.id)))
  const runnableIds = new Set(nodes.map((node) => node.id))
  return {
    id: workflow.id,
    name: workflow.name,
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.type,
      config: normalizeNodeConfig(node.type, node.config),
      outputConfig: normalizeOutputConfig(node.outputConfig),
    })),
    edges: workflow.edges.filter((edge) => runnableIds.has(edge.sourceNodeId) && runnableIds.has(edge.targetNodeId)).map((edge) => ({
      id: edge.id,
      sourceNodeId: edge.sourceNodeId,
      sourcePortId: edge.sourcePortId,
      targetNodeId: edge.targetNodeId,
      targetPortId: edge.targetPortId,
    })),
  }
}

export async function runWorkflow(workflowId: string, nodeId?: string) {
  const store = useWorkflowStore.getState()
  const workflow = store.getWorkflow(workflowId)
  const targetIsViewLaunch = Boolean(nodeId && workflow?.nodes.some((node) => node.id === nodeId && isViewLauncherType(node.type)))
  const viewLaunchUpstream = targetIsViewLaunch && nodeId && workflow
    ? store.getTopologicalOrder(workflowId).filter((node) => isBackendRunnableType(node.type) && isUpstreamOfWorkflowNode(workflow, node.id, nodeId))
    : []
  if (targetIsViewLaunch && viewLaunchUpstream.length === 0) {
    launchWorkflowViewNodes(workflowId, nodeId)
    return null
  }
  const spec = toSpec(workflowId, targetIsViewLaunch ? new Set(viewLaunchUpstream.map((node) => node.id)) : undefined)
  if (!spec) return null
  if (spec.nodes.length === 0) {
    launchWorkflowViewNodes(workflowId, nodeId)
    return null
  }
  const runnableIds = new Set(spec.nodes.map((node) => node.id))
  const ordered = store.getTopologicalOrder(workflowId).filter((node) => runnableIds.has(node.id))
  const backendNodeId = targetIsViewLaunch ? undefined : nodeId
  const nodesToUpdate = backendNodeId ? ordered.filter((n) => {
    const isUpstream = (target: string): boolean => target === backendNodeId || spec.edges.some((e) => e.targetNodeId === target && isUpstream(e.sourceNodeId))
    return isUpstream(n.id)
  }) : ordered
  nodesToUpdate.forEach((node) => store.updateNodeStatus(workflowId, node.id, 'running', null))
  try {
    const record = await fetchBackendJson<WorkflowRunRecord>('/workflow/run', { method: 'POST', body: JSON.stringify({ spec, node_id: backendNodeId }) })
    const byId = new Map(record.nodes.map((node) => [node.node_id, node]))
    ordered.forEach((node) => store.updateNodeStatus(workflowId, node.id, 'idle', null))
    nodesToUpdate.forEach((node) => {
      const item = byId.get(node.id)
      if (!item) return
      if (item.status === 'done') {
        store.applyNodeExecutionResult(workflowId, node.id, item.outputs)
        return
      }
      if (item.status === 'error') {
        store.updateNodeStatus(workflowId, node.id, 'error', item.error?.message ?? 'Workflow run failed')
      }
    })
    if (!refreshProjectBrowserAfterWorkflowRun(record.nodes)) await useProjectStore.getState().refreshProjectBrowser()
    launchWorkflowViewNodes(workflowId, nodeId)
    return record
  } catch (error) {
    const message = error instanceof BackendRequestError || error instanceof Error ? error.message : 'Workflow run failed'
    nodesToUpdate.forEach((node) => store.updateNodeStatus(workflowId, node.id, 'error', message))
    throw error
  }
}

const isViewLauncherType = (type: string) => isWorkflowCrossplotViewType(type) || isWorkflowDepthAlignViewType(type)

function launchWorkflowViewNodes(workflowId: string, nodeId?: string) {
  launchWorkflowCrossplotNodes(workflowId, nodeId)
  launchWorkflowDepthAlignNodes(workflowId, nodeId)
}

function isUpstreamOfWorkflowNode(workflow: { edges: Array<{ sourceNodeId: string; targetNodeId: string }> }, candidateId: string, targetId: string, visited = new Set<string>()): boolean {
  if (visited.has(targetId)) return false
  visited.add(targetId)
  return workflow.edges.some((edge) => edge.targetNodeId === targetId && (edge.sourceNodeId === candidateId || isUpstreamOfWorkflowNode(workflow, candidateId, edge.sourceNodeId, visited)))
}
