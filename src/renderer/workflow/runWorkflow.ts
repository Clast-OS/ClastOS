import { fetchBackendJson } from '../lib/backendClient'
import { BackendRequestError } from '../lib/backendErrors'
import { useProjectStore } from '../shared/stores/projectStore'
import { useWorkflowStore } from '../stores/workflowStore'
import type { OutputConfig } from './types'
import { getDefaultNodeConfig } from './nodes'
import { isUserNodeType } from './nodes/userNode'

interface WorkflowRunNodeRecord { node_id: string; status: 'idle' | 'done' | 'error'; outputs: Record<string, unknown>; error?: { message?: string } | null }
interface WorkflowRunRecord { status: 'done' | 'error'; nodes: WorkflowRunNodeRecord[] }

const isBackendRunnableType = (type: string) => type === 'scope' || type === 'vshale' || isUserNodeType(type)
const DEFAULT_OUTPUT_CONFIG = { target: 'parent', datasetName: '', suffix: '', onConflict: 'overwrite' } as const

const normalizeNodeConfig = (type: string, config: Record<string, unknown>) => ({ ...getDefaultNodeConfig(type), ...config })

const normalizeOutputConfig = (config: OutputConfig | undefined) => ({ ...DEFAULT_OUTPUT_CONFIG, ...(config ?? {}) })

const toSpec = (workflowId: string) => {
  const workflow = useWorkflowStore.getState().getWorkflow(workflowId)
  if (!workflow) return null
  const nodes = workflow.nodes.filter((node) => isBackendRunnableType(node.type))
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
  const spec = toSpec(workflowId)
  if (!spec || spec.nodes.length === 0) return null
  const runnableIds = new Set(spec.nodes.map((node) => node.id))
  const ordered = store.getTopologicalOrder(workflowId).filter((node) => runnableIds.has(node.id))
  
  // Set only the relevant nodes to running.
  const nodesToUpdate = nodeId 
    ? ordered.filter((n) => {
        // Simple dependency pruning to mirror backend logic
        const isUpstream = (target: string): boolean => {
          if (target === nodeId) return true
          return spec.edges.some(e => e.targetNodeId === target && isUpstream(e.sourceNodeId))
        }
        return isUpstream(n.id)
      })
    : ordered

  nodesToUpdate.forEach((node) => store.updateNodeStatus(workflowId, node.id, 'running', null))
  
  try {
    const record = await fetchBackendJson<WorkflowRunRecord>('/workflow/run', { method: 'POST', body: JSON.stringify({ spec, node_id: nodeId }) })
    const byId = new Map(record.nodes.map((node) => [node.node_id, node]))
    
    // Reset status of all nodes first to clear 'running'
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
    await useProjectStore.getState().refreshProjectBrowser()
    return record
  } catch (error) {
    const message = error instanceof BackendRequestError || error instanceof Error ? error.message : 'Workflow run failed'
    nodesToUpdate.forEach((node) => store.updateNodeStatus(workflowId, node.id, 'error', message))
    throw error
  }
}
