import type { StoreApi } from 'zustand'
import type { GlobalExecutionMode, NodeCanvasState, NodeExecutionMode, NodeStatus, OutputConfig, Workflow, WorkflowEdge, WorkflowNode } from '../editor/types'

export interface WorkflowStoreState { workflows: Workflow[]; activeWorkflowId: string | null }
export interface WorkflowStoreWorkflowActions { createWorkflow: (name?: string) => string; deleteWorkflow: (id: string) => void; renameWorkflow: (id: string, name: string) => void; upsertWorkflow: (workflow: Workflow) => void; setActiveWorkflow: (id: string | null) => void }
export interface WorkflowStoreNodeActions {
  addNode: (workflowId: string, type: string, position: { x: number; y: number }, config?: Record<string, unknown>) => string
  removeNode: (workflowId: string, nodeId: string) => void
  updateNodePosition: (workflowId: string, nodeId: string, position: { x: number; y: number }) => void
  setNodeWidthPx: (workflowId: string, nodeId: string, widthPx: number) => void
  updateNodeConfig: (workflowId: string, nodeId: string, config: Record<string, unknown>) => void
  updateNodeStatus: (workflowId: string, nodeId: string, status: NodeStatus, error?: string | null) => void
  updateNodeOutputs: (workflowId: string, nodeId: string, outputs: Record<string, unknown>) => void
  applyNodeExecutionResult: (workflowId: string, nodeId: string, outputs: Record<string, unknown>) => void
  setNodeExecutionMode: (workflowId: string, nodeId: string, mode: NodeExecutionMode) => void
  setAllNodesExecutionMode: (workflowId: string, mode: NodeExecutionMode) => void
  setNodeOutputConfig: (workflowId: string, nodeId: string, config: OutputConfig) => void
  setNodeCanvasState: (workflowId: string, nodeId: string, state: NodeCanvasState) => void
  setNodeCanvasId: (workflowId: string, nodeId: string, canvasId: string | null) => void
  markDownstreamStale: (workflowId: string, nodeId: string) => void
}
export interface WorkflowStoreGraphActions { addEdge: (workflowId: string, edge: Omit<WorkflowEdge, 'id'>) => string; removeEdge: (workflowId: string, edgeId: string) => void }
export interface WorkflowFocusRequest { workflowId: string; nodeId: string; token: number }
export interface WorkflowStoreUiActions {
  focusRequest: WorkflowFocusRequest | null
  /** Ask the workflow canvas to centre a freshly added node. Transient, never persisted. */
  requestNodeFocus: (workflowId: string, nodeId: string) => void
  clearNodeFocusRequest: () => void
}
export interface WorkflowStoreSelectors {
  getWorkflow: (id: string) => Workflow | undefined; getActiveWorkflow: () => Workflow | undefined; getNode: (workflowId: string, nodeId: string) => WorkflowNode | undefined
  getDownstreamNodes: (workflowId: string, nodeId: string) => WorkflowNode[]; getTopologicalOrder: (workflowId: string) => WorkflowNode[]
  getStaleNodes: (workflowId: string) => WorkflowNode[]; getEagerStaleNodes: (workflowId: string) => WorkflowNode[]
}
export type WorkflowStore = WorkflowStoreState & WorkflowStoreWorkflowActions & WorkflowStoreNodeActions & WorkflowStoreGraphActions & WorkflowStoreUiActions & WorkflowStoreSelectors
export type SetWorkflowStore = StoreApi<WorkflowStore>['setState']
export type GetWorkflowStore = StoreApi<WorkflowStore>['getState']
export type WorkflowPatch = Partial<Workflow> & { globalExecutionMode?: GlobalExecutionMode }
