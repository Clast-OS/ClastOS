import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { electronStorage } from '../lib/electronStorage'
import { getDefaultNodeConfig } from '../workflow/nodes'
import type {
  GlobalExecutionMode,
  NodeCanvasState,
  NodeExecutionMode,
  NodeStatus,
  OutputConfig,
  Workflow,
  WorkflowEdge,
  WorkflowNode,
} from '../workflow/types'

const DEFAULT_OUTPUT_CONFIG: OutputConfig = {
  target: 'parent',
  datasetName: '',
  suffix: '',
  onConflict: 'overwrite',
}
const REMOVED_NODE_TYPES = new Set([
  'canvas_view',
  'crossplot',
  'curve_output',
  'curve_selector',
  'vshale_linear',
  'well_canvas',
  'well_source',
])
const DEFAULT_NODE_WIDTH_PX = 360
const MIN_NODE_WIDTH_PX = 280
const MAX_NODE_WIDTH_PX = 520
const LEGACY_DEFAULT_PERCENT = 24
const clampNodeWidth = (widthPx: number) => Math.max(MIN_NODE_WIDTH_PX, Math.min(MAX_NODE_WIDTH_PX, widthPx))
const fromLegacyPercent = (widthPercent: number) => clampNodeWidth(Math.round((DEFAULT_NODE_WIDTH_PX * widthPercent) / LEGACY_DEFAULT_PERCENT))
const normalizeNodeConfig = (type: string, config: Record<string, unknown> | undefined) => ({
  ...getDefaultNodeConfig(type),
  ...(config ?? {}),
})
const filterRemovedNodes = (workflow: Workflow): Workflow => {
  const nodeIds = new Set(
    workflow.nodes
      .filter((node) => !REMOVED_NODE_TYPES.has(node.type))
      .map((node) => node.id)
  )
  const nodes = workflow.nodes.filter((node) => nodeIds.has(node.id))
  const edges = workflow.edges.filter((edge) => nodeIds.has(edge.sourceNodeId) && nodeIds.has(edge.targetNodeId))
  return { ...workflow, nodes, edges, globalExecutionMode: getGlobalMode(nodes) }
}
const normalizeWorkflow = (workflow: Workflow): Workflow => filterRemovedNodes({
  ...workflow,
  lastNodeWidthPx: workflow.lastNodeWidthPx ?? DEFAULT_NODE_WIDTH_PX,
  nodes: workflow.nodes.map((node) => ({
    ...node,
    config: normalizeNodeConfig(node.type, node.config),
    outputConfig: { ...DEFAULT_OUTPUT_CONFIG, ...(node.outputConfig ?? {}) },
    widthPx: clampNodeWidth(node.widthPx ?? DEFAULT_NODE_WIDTH_PX),
  })),
})

interface WorkflowStore {
  workflows: Workflow[]
  activeWorkflowId: string | null
  createWorkflow: (name: string) => string
  deleteWorkflow: (id: string) => void
  renameWorkflow: (id: string, name: string) => void
  upsertWorkflow: (workflow: Workflow) => void
  setActiveWorkflow: (id: string | null) => void
  addNode: (
    workflowId: string,
    type: string,
    position: { x: number; y: number },
    config?: Record<string, unknown>
  ) => string
  removeNode: (workflowId: string, nodeId: string) => void
  updateNodePosition: (
    workflowId: string,
    nodeId: string,
    position: { x: number; y: number }
  ) => void
  setNodeWidthPx: (
    workflowId: string,
    nodeId: string,
    widthPx: number
  ) => void
  updateNodeConfig: (
    workflowId: string,
    nodeId: string,
    config: Record<string, unknown>
  ) => void
  updateNodeStatus: (
    workflowId: string,
    nodeId: string,
    status: NodeStatus,
    error?: string | null
  ) => void
  updateNodeOutputs: (
    workflowId: string,
    nodeId: string,
    outputs: Record<string, unknown>
  ) => void
  applyNodeExecutionResult: (
    workflowId: string,
    nodeId: string,
    outputs: Record<string, unknown>
  ) => void
  setNodeExecutionMode: (
    workflowId: string,
    nodeId: string,
    mode: NodeExecutionMode
  ) => void
  setAllNodesExecutionMode: (workflowId: string, mode: NodeExecutionMode) => void
  setNodeOutputConfig: (
    workflowId: string,
    nodeId: string,
    config: OutputConfig
  ) => void
  setNodeCanvasState: (
    workflowId: string,
    nodeId: string,
    state: NodeCanvasState
  ) => void
  setNodeCanvasId: (
    workflowId: string,
    nodeId: string,
    canvasId: string | null
  ) => void
  markDownstreamStale: (workflowId: string, nodeId: string) => void
  addEdge: (workflowId: string, edge: Omit<WorkflowEdge, 'id'>) => string
  removeEdge: (workflowId: string, edgeId: string) => void
  getWorkflow: (id: string) => Workflow | undefined
  getActiveWorkflow: () => Workflow | undefined
  getNode: (workflowId: string, nodeId: string) => WorkflowNode | undefined
  getDownstreamNodes: (workflowId: string, nodeId: string) => WorkflowNode[]
  getTopologicalOrder: (workflowId: string) => WorkflowNode[]
  getStaleNodes: (workflowId: string) => WorkflowNode[]
  getEagerStaleNodes: (workflowId: string) => WorkflowNode[]
}

const now = () => Date.now()

const getGlobalMode = (nodes: WorkflowNode[]): GlobalExecutionMode => {
  if (nodes.length === 0 || nodes.every((node) => node.executionMode === 'eager')) return 'eager'
  if (nodes.every((node) => node.executionMode === 'lazy')) return 'lazy'
  return 'mixed'
}

const updateWorkflow = (
  workflows: Workflow[],
  workflowId: string,
  apply: (workflow: Workflow) => Workflow,
) => workflows.map((workflow) => (workflow.id === workflowId ? apply(workflow) : workflow))

const touch = (workflow: Workflow, patch: Partial<Workflow>): Workflow => ({
  ...workflow,
  ...patch,
  modifiedAt: now(),
})

const downstreamIds = (workflow: Workflow, nodeId: string) => {
  const visited = new Set<string>()
  const queue = [nodeId]
  while (queue.length > 0) {
    const current = queue.shift()
    if (!current) continue
    workflow.edges
      .filter((edge) => edge.sourceNodeId === current)
      .forEach((edge) => {
        if (visited.has(edge.targetNodeId)) return
        visited.add(edge.targetNodeId)
        queue.push(edge.targetNodeId)
      })
  }
  return visited
}

export const useWorkflowStore = create<WorkflowStore>()(
  persist(
    (set, get) => ({
      workflows: [],
      activeWorkflowId: null,

      createWorkflow: (name) => {
        const timestamp = now()
        const workflow: Workflow = {
          id: crypto.randomUUID(),
          name,
          nodes: [],
          edges: [],
          lastNodeWidthPx: DEFAULT_NODE_WIDTH_PX,
          globalExecutionMode: 'eager',
          createdAt: timestamp,
          modifiedAt: timestamp,
        }
        set((state) => ({ workflows: [...state.workflows, workflow] }))
        return workflow.id
      },

      deleteWorkflow: (id) =>
        set((state) => ({
          workflows: state.workflows.filter((workflow) => workflow.id !== id),
          activeWorkflowId: state.activeWorkflowId === id ? null : state.activeWorkflowId,
        })),

      renameWorkflow: (id, name) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, id, (workflow) => touch(workflow, { name })),
        })),

      upsertWorkflow: (workflow) =>
        set((state) => {
          const next = normalizeWorkflow(workflow)
          const exists = state.workflows.some((entry) => entry.id === next.id)
          return {
            workflows: exists
              ? state.workflows.map((entry) => (entry.id === next.id ? next : entry))
              : [...state.workflows, next],
          }
        }),

      setActiveWorkflow: (id) => set({ activeWorkflowId: id }),

      addNode: (workflowId, type, position, config = {}) => {
        const workflow = get().getWorkflow(workflowId)
        const defaultConfig = getDefaultNodeConfig(type)
        const node: WorkflowNode = {
          id: crypto.randomUUID(),
          type,
          position,
          widthPx: workflow?.lastNodeWidthPx ?? DEFAULT_NODE_WIDTH_PX,
          config: { ...defaultConfig, ...config },
          executionMode: 'eager',
          status: 'idle',
          error: null,
          outputs: {},
          outputConfig: { ...DEFAULT_OUTPUT_CONFIG },
          canvasState: 'none',
          canvasId: null,
          lastExecutedAt: null,
        }
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: [...workflow.nodes, node],
              globalExecutionMode: getGlobalMode([...workflow.nodes, node]),
            })
          ),
        }))
        return node.id
      },

      removeNode: (workflowId, nodeId) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) => {
            const nodes = workflow.nodes.filter((node) => node.id !== nodeId)
            const edges = workflow.edges.filter(
              (edge) => edge.sourceNodeId !== nodeId && edge.targetNodeId !== nodeId
            )
            return touch(workflow, { nodes, edges, globalExecutionMode: getGlobalMode(nodes) })
          }),
        })),

      updateNodePosition: (workflowId, nodeId, position) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId ? { ...node, position } : node
              ),
            })
          ),
        })),

      setNodeWidthPx: (workflowId, nodeId, widthPx) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              lastNodeWidthPx: clampNodeWidth(widthPx),
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId
                  ? {
                      ...node,
                      widthPx: clampNodeWidth(widthPx),
                    }
                  : node
              ),
            })
          ),
        })),

      updateNodeConfig: (workflowId, nodeId, config) => {
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId ? { ...node, config, status: 'stale', error: null } : node
              ),
            })
          ),
        }))
        get().markDownstreamStale(workflowId, nodeId)
      },

      updateNodeStatus: (workflowId, nodeId, status, error = null) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId
                  ? {
                      ...node,
                      status,
                      error,
                      lastExecutedAt: status === 'done' ? now() : node.lastExecutedAt,
                    }
                  : node
              ),
            })
          ),
        })),

      updateNodeOutputs: (workflowId, nodeId, outputs) => {
        const executedAt = now()
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId
                  ? {
                      ...node,
                      outputs,
                      error: null,
                      status: 'done',
                      lastExecutedAt: executedAt,
                    }
                  : node
              ),
            })
          ),
        }))
        get().markDownstreamStale(workflowId, nodeId)
      },

      applyNodeExecutionResult: (workflowId, nodeId, outputs) => {
        const executedAt = now()
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId
                  ? {
                      ...node,
                      outputs,
                      error: null,
                      status: 'done',
                      lastExecutedAt: executedAt,
                    }
                  : node
              ),
            })
          ),
        }))
      },

      setNodeExecutionMode: (workflowId, nodeId, mode) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) => {
            const nodes = workflow.nodes.map((node) =>
              node.id === nodeId ? { ...node, executionMode: mode } : node
            )
            return touch(workflow, { nodes, globalExecutionMode: getGlobalMode(nodes) })
          }),
        })),

      setAllNodesExecutionMode: (workflowId, mode) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) => {
            const nodes = workflow.nodes.map((node) => ({ ...node, executionMode: mode }))
            return touch(workflow, { nodes, globalExecutionMode: mode })
          }),
        })),

      setNodeOutputConfig: (workflowId, nodeId, config) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId ? { ...node, outputConfig: config } : node
              ),
            })
          ),
        })),

      setNodeCanvasState: (workflowId, nodeId, state) =>
        set((store) => ({
          workflows: updateWorkflow(store.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId ? { ...node, canvasState: state } : node
              ),
            })
          ),
        })),

      setNodeCanvasId: (workflowId, nodeId, canvasId) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                node.id === nodeId
                  ? { ...node, canvasId, canvasState: canvasId ? 'open' : 'none' }
                  : node
              ),
            })
          ),
        })),

      markDownstreamStale: (workflowId, nodeId) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) => {
            const staleIds = downstreamIds(workflow, nodeId)
            if (staleIds.size === 0) return workflow
            return touch(workflow, {
              nodes: workflow.nodes.map((node) =>
                staleIds.has(node.id) ? { ...node, status: 'stale' } : node
              ),
            })
          }),
        })),

      addEdge: (workflowId, edge) => {
        const nextEdge = { id: crypto.randomUUID(), ...edge }
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, { edges: [...workflow.edges, nextEdge] })
          ),
        }))
        return nextEdge.id
      },

      removeEdge: (workflowId, edgeId) =>
        set((state) => ({
          workflows: updateWorkflow(state.workflows, workflowId, (workflow) =>
            touch(workflow, {
              edges: workflow.edges.filter((edge) => edge.id !== edgeId),
            })
          ),
        })),

      getWorkflow: (id) => get().workflows.find((workflow) => workflow.id === id),
      getActiveWorkflow: () => {
        const activeWorkflowId = get().activeWorkflowId
        return activeWorkflowId ? get().getWorkflow(activeWorkflowId) : undefined
      },
      getNode: (workflowId, nodeId) =>
        get()
          .getWorkflow(workflowId)
          ?.nodes.find((node) => node.id === nodeId),

      getDownstreamNodes: (workflowId, nodeId) => {
        const workflow = get().getWorkflow(workflowId)
        if (!workflow) return []
        const ids = downstreamIds(workflow, nodeId)
        return workflow.nodes.filter((node) => ids.has(node.id))
      },

      getTopologicalOrder: (workflowId) => {
        const workflow = get().getWorkflow(workflowId)
        if (!workflow) return []
        const incoming: Record<string, number> = {}
        const adjacency: Record<string, string[]> = {}
        workflow.nodes.forEach((node) => {
          incoming[node.id] = 0
          adjacency[node.id] = []
        })
        workflow.edges.forEach((edge) => {
          incoming[edge.targetNodeId] = (incoming[edge.targetNodeId] ?? 0) + 1
          adjacency[edge.sourceNodeId] = [...(adjacency[edge.sourceNodeId] ?? []), edge.targetNodeId]
        })
        const queue = workflow.nodes.filter((node) => incoming[node.id] === 0).map((node) => node.id)
        const order: WorkflowNode[] = []
        while (queue.length > 0) {
          const nodeId = queue.shift()
          if (!nodeId) continue
          const node = workflow.nodes.find((entry) => entry.id === nodeId)
          if (node) order.push(node)
          adjacency[nodeId]?.forEach((targetId) => {
            incoming[targetId] -= 1
            if (incoming[targetId] === 0) queue.push(targetId)
          })
        }
        const included = new Set(order.map((node) => node.id))
        return [...order, ...workflow.nodes.filter((node) => !included.has(node.id))]
      },

      getStaleNodes: (workflowId) =>
        get()
          .getWorkflow(workflowId)
          ?.nodes.filter((node) => node.status === 'stale') ?? [],

      getEagerStaleNodes: (workflowId) =>
        get()
          .getWorkflow(workflowId)
          ?.nodes.filter((node) => node.status === 'stale' && node.executionMode === 'eager') ?? [],
    }),
    {
      name: 'clastos-workflows',
      version: 4,
      storage: createJSONStorage(() => electronStorage),
      migrate: (persistedState) => {
        type LegacyNode = Omit<WorkflowNode, 'widthPx'> & { widthPx?: number; widthPercent?: number }
        type LegacyWorkflow = Omit<Workflow, 'lastNodeWidthPx' | 'nodes'> & {
          lastNodeWidthPx?: number
          lastNodeWidthPercent?: number
          nodes: LegacyNode[]
        }
        const store = persistedState as {
          activeWorkflowId?: string | null
          workflows?: LegacyWorkflow[]
        }
        return {
          activeWorkflowId: store.activeWorkflowId ?? null,
          workflows: (store.workflows ?? []).map((workflow) => filterRemovedNodes({
            ...workflow,
            lastNodeWidthPx: workflow.lastNodeWidthPx
              ?? fromLegacyPercent(workflow.lastNodeWidthPercent ?? LEGACY_DEFAULT_PERCENT),
            nodes: workflow.nodes.map((node) => ({
              ...node,
              config: normalizeNodeConfig(node.type, node.config),
              outputConfig: { ...DEFAULT_OUTPUT_CONFIG, ...(node.outputConfig ?? {}) },
              widthPx: node.widthPx
                ?? fromLegacyPercent(node.widthPercent ?? workflow.lastNodeWidthPercent ?? LEGACY_DEFAULT_PERCENT),
            })),
          })),
        }
      },
      partialize: ({ workflows, activeWorkflowId }) => ({ workflows, activeWorkflowId }),
    }
  )
)

declare global {
  interface Window {
    __workflowStore?: typeof useWorkflowStore
  }
}

if (typeof window !== 'undefined') {
  window.__workflowStore = useWorkflowStore
}
