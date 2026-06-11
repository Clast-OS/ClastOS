import { runScopedAndPersistUserNode } from '../../user-nodes/api'
import { refreshProjectBrowserAfterUserNodePersist } from '../../user-nodes/userNodeProjectRefresh'
import { BackendRequestError } from '../../../lib/backendErrors'
import { useWorkflowStore } from '../store'
import { filterScopeContract } from './components/targetScopeContract'
import type { ScopeV1Contract } from './contracts/scopeV1'
import { isUserNodeType } from './nodes/userNode'
import type { WorkflowNode } from './types'
import type { UserNodeRunResult } from '../../user-nodes/types'

const params = (config: Record<string, unknown>) =>
  typeof config.params === 'object' && config.params ? config.params as Record<string, unknown> : {}

export async function runUserNodeFromScope(workflowId: string, nodeId: string): Promise<boolean> {
  const execution = getScopedUserNodeExecution(workflowId, nodeId)
  if (!execution) return false
  const { store, node, scope } = execution
  store.updateNodeStatus(workflowId, nodeId, 'running', null)
  const result = await runScopedAndPersistUserNode(userNodeId(node), payload(node, scope)).catch((error: unknown) => {
    store.updateNodeStatus(workflowId, nodeId, 'error', errorMessage(error))
    throw error
  })
  if (result.status === 'done') {
    store.applyNodeExecutionResult(workflowId, nodeId, outputs(result))
    refreshProjectBrowserAfterUserNodePersist(result)
  } else {
    store.updateNodeStatus(workflowId, nodeId, 'error', message(result))
  }
  return true
}

export function getScopedUserNodeExecution(workflowId: string, nodeId: string) {
  const store = useWorkflowStore.getState()
  const workflow = store.getWorkflow(workflowId)
  const node = workflow?.nodes.find((item) => item.id === nodeId)
  if (!workflow || !node || !isUserNodeType(node.type)) return null
  const scope = currentScope(workflow.nodes, workflow.edges, node)
  if (!scope) return null
  return { store, workflow, node, scope }
}

export function workflowScopedLaunchRequest(workflowId: string, nodeId: string) {
  const execution = getScopedUserNodeExecution(workflowId, nodeId)
  if (!execution) return null
  const result = asUserNodeRunResult(execution.node.outputs.result)
  if (!result || result.persisted_outputs.length === 0) return null
  return {
    mode: 'scoped' as const,
    result,
    params: params(execution.node.config),
    scope: execution.scope,
    outputConfig: { ...execution.node.outputConfig },
    curveName: typeof execution.node.config.curveName === 'string' ? execution.node.config.curveName : null,
    writeEnabled: execution.node.config.writeEnabled !== false,
    workflowId,
    workflowNodeId: nodeId,
  }
}

function payload(node: WorkflowNode, scope: ScopeV1Contract) {
  return {
    scope,
    params: params(node.config),
    outputConfig: { ...node.outputConfig },
    curveName: typeof node.config.curveName === 'string' ? node.config.curveName : null,
    writeEnabled: node.config.writeEnabled !== false,
  }
}

function currentScope(nodes: WorkflowNode[], edges: { sourceNodeId: string; targetNodeId: string; targetPortId: string }[], node: WorkflowNode) {
  const edge = edges.find((item) => item.targetNodeId === node.id && item.targetPortId === 'scope')
  const scopeNode = nodes.find((item) => item.id === edge?.sourceNodeId && item.type === 'scope')
  const contract = scopeNode?.outputs.scope as ScopeV1Contract | undefined
  if (!scopeNode || !contract?.resolved?.length || !sameScopeConfig(contract, scopeNode)) return null
  const filtered = filterScopeContract(contract, node.type, node.config)
  return filtered?.resolved?.length ? filtered : null
}

function sameScopeConfig(contract: ScopeV1Contract, scopeNode: WorkflowNode) {
  return JSON.stringify(contract.selection) === JSON.stringify(scopeNode.config.selection) &&
    JSON.stringify(contract.requirement) === JSON.stringify(scopeNode.config.requirement) &&
    JSON.stringify(contract.requirements ?? []) === JSON.stringify(scopeNode.config.requirements ?? [])
}

function userNodeId(node: WorkflowNode) {
  return String(node.config.userNodeId ?? node.type.slice('user_node:'.length))
}

function outputs(result: Awaited<ReturnType<typeof runScopedAndPersistUserNode>>) {
  const summary = typeof result.outputs === 'object' && result.outputs ? result.outputs.summary : null
  return { result, summary: summary ?? { persisted_outputs: result.persisted_outputs } }
}

function asUserNodeRunResult(value: unknown): UserNodeRunResult | null {
  if (typeof value !== 'object' || value == null) return null
  const candidate = value as Partial<UserNodeRunResult>
  return Array.isArray(candidate.persisted_outputs) ? candidate as UserNodeRunResult : null
}

function message(result: Awaited<ReturnType<typeof runScopedAndPersistUserNode>>) {
  if (result.traceback) return result.traceback
  if (result.validation_errors.length) return result.validation_errors.join('; ')
  return 'User node failed.'
}

function errorMessage(error: unknown) {
  return error instanceof BackendRequestError || error instanceof Error ? error.message : 'User node failed.'
}
