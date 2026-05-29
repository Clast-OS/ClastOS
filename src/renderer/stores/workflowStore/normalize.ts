import { getDefaultNodeConfig } from '../../workflow/nodes'
import type { Workflow } from '../../workflow/types'
import { DEFAULT_NODE_WIDTH_PX, DEFAULT_OUTPUT_CONFIG, REMOVED_NODE_TYPES, clampNodeWidth } from './constants'
import { getGlobalMode } from './helpers'

export const normalizeNodeConfig = (type: string, config: Record<string, unknown> | undefined) => ({
  ...getDefaultNodeConfig(type),
  ...(config ?? {}),
})

export const filterRemovedNodes = (workflow: Workflow): Workflow => {
  const nodeIds = new Set(workflow.nodes.filter((node) => !REMOVED_NODE_TYPES.has(node.type)).map((node) => node.id))
  const nodes = workflow.nodes.filter((node) => nodeIds.has(node.id))
  const edges = workflow.edges.filter((edge) => nodeIds.has(edge.sourceNodeId) && nodeIds.has(edge.targetNodeId))
  return { ...workflow, nodes, edges, globalExecutionMode: getGlobalMode(nodes) }
}

export const normalizeWorkflow = (workflow: Workflow): Workflow => filterRemovedNodes({
  ...workflow,
  lastNodeWidthPx: workflow.lastNodeWidthPx ?? DEFAULT_NODE_WIDTH_PX,
  nodes: workflow.nodes.map((node) => ({
    ...node,
    config: normalizeNodeConfig(node.type, node.config),
    outputConfig: { ...DEFAULT_OUTPUT_CONFIG, ...(node.outputConfig ?? {}) },
    widthPx: clampNodeWidth(node.widthPx ?? DEFAULT_NODE_WIDTH_PX),
  })),
})
