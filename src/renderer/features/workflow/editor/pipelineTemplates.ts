import { useWorkflowStore } from '../store'
import { validateConnection } from './connectionValidator'
import { getNodeByType } from './nodes'

/**
 * Pipeline templates: dropping a node that cannot run standalone brings its
 * required upstream with it. Train Regressor and Model Benchmark both refuse
 * raw-scope wires — they only accept the QC Audit `clean_scope` — so either
 * node without a Scope in the workflow lands as Scope → QC Audit → node,
 * already wired. When a Scope already exists the node drops alone for
 * manual wiring.
 */

export const TRAIN_PIPELINE_GAP_PX = 440

/** Node types that land with the Scope → QC Audit upstream attached. */
export const QC_PIPELINE_TARGETS = ['ml_train_regressor', 'ml_model_benchmark'] as const
export type QcPipelineTarget = (typeof QC_PIPELINE_TARGETS)[number]

export const isQcPipelineTarget = (type: string): type is QcPipelineTarget =>
  (QC_PIPELINE_TARGETS as readonly string[]).includes(type)

export interface PipelineDropNode {
  type: string
  position: { x: number; y: number }
}

export interface PipelineDropEdge {
  sourceIndex: number
  sourcePortId: string
  targetIndex: number
  targetPortId: string
}

export interface PipelineDropPlan {
  nodes: PipelineDropNode[]
  edges: PipelineDropEdge[]
}

/** Pure plan: full triple when the workflow has no Scope, lone node otherwise. */
export function planQcPipelineDrop(
  targetType: QcPipelineTarget,
  hasScope: boolean,
  rowStart: { x: number; y: number },
): PipelineDropPlan {
  if (hasScope) {
    return { nodes: [{ type: targetType, position: { ...rowStart } }], edges: [] }
  }
  return {
    nodes: [
      { type: 'scope', position: { x: rowStart.x, y: rowStart.y } },
      { type: 'ml_qc_audit', position: { x: rowStart.x + TRAIN_PIPELINE_GAP_PX, y: rowStart.y } },
      { type: targetType, position: { x: rowStart.x + TRAIN_PIPELINE_GAP_PX * 2, y: rowStart.y } },
    ],
    edges: [
      { sourceIndex: 0, sourcePortId: 'scope', targetIndex: 1, targetPortId: 'scope' },
      { sourceIndex: 1, sourcePortId: 'clean_scope', targetIndex: 2, targetPortId: 'scope' },
    ],
  }
}

/** Pure plan: full Scope → QC → Train triple, or a lone Train. */
export function planTrainPipelineDrop(hasScope: boolean, rowStart: { x: number; y: number }): PipelineDropPlan {
  return planQcPipelineDrop('ml_train_regressor', hasScope, rowStart)
}

/** Pure plan: full Scope → QC → Benchmark triple, or a lone Benchmark. */
export function planBenchmarkPipelineDrop(hasScope: boolean, rowStart: { x: number; y: number }): PipelineDropPlan {
  return planQcPipelineDrop('ml_model_benchmark', hasScope, rowStart)
}

/** Horizontal gap between a dropped Scope and its attached compute node. */
export const SCOPE_ATTACHED_GAP_PX = 440

/**
 * Compute nodes that land with Scope attached (their registration opts in
 * via `scopeHints.autoAttachScope` and exposes a `scope` input port).
 * QC-gated nodes keep their dedicated triple and are excluded here; view
 * nodes without a scope input (crossplot, pickett) land alone as before.
 */
export function wantsAttachedScope(type: string): boolean {
  if (isQcPipelineTarget(type)) return false
  const registration = getNodeByType(type)
  if (registration?.scopeHints?.autoAttachScope !== true) return false
  return (registration.inputs ?? []).some((input) => input.id === 'scope' && input.type === 'scope')
}

/** Pure plan: Scope → node with the scope wire when no Scope exists, lone node otherwise. */
export function planScopeAttachedDrop(type: string, hasScope: boolean, rowStart: { x: number; y: number }): PipelineDropPlan {
  if (hasScope) {
    return { nodes: [{ type, position: { ...rowStart } }], edges: [] }
  }
  return {
    nodes: [
      { type: 'scope', position: { x: rowStart.x, y: rowStart.y } },
      { type, position: { x: rowStart.x + SCOPE_ATTACHED_GAP_PX, y: rowStart.y } },
    ],
    edges: [
      { sourceIndex: 0, sourcePortId: 'scope', targetIndex: 1, targetPortId: 'scope' },
    ],
  }
}

/** Drop a scope-hungry node with its Scope attached. Row starts at `rowStart`. */
export function addScopeAttached(workflowId: string, type: string, rowStart: { x: number; y: number }): string[] {
  const workflow = useWorkflowStore.getState().getWorkflow(workflowId)
  if (!workflow) return []
  const plan = planScopeAttachedDrop(type, workflow.nodes.some((node) => node.type === 'scope'), rowStart)
  return applyPlan(workflowId, plan)
}

/** Row start below existing content so quick-adds never cover the canvas. */
export function nextFreeRowStart(positions: Array<{ x: number; y: number }>): { x: number; y: number } {
  if (positions.length === 0) return { x: 80, y: 120 }
  return { x: 80, y: Math.max(...positions.map((position) => position.y)) + 260 }
}

const applyPlan = (workflowId: string, plan: PipelineDropPlan): string[] => {
  const store = useWorkflowStore.getState()
  const ids = plan.nodes.map((node) => store.addNode(workflowId, node.type, node.position))
  plan.edges.forEach((edge) => {
    const sourceType = plan.nodes[edge.sourceIndex]?.type ?? ''
    const targetType = plan.nodes[edge.targetIndex]?.type ?? ''
    if (!validateConnection(sourceType, edge.sourcePortId, targetType, edge.targetPortId).valid) return
    store.addEdge(workflowId, {
      sourceNodeId: ids[edge.sourceIndex],
      sourcePortId: edge.sourcePortId,
      targetNodeId: ids[edge.targetIndex],
      targetPortId: edge.targetPortId,
    })
  })
  return ids
}

/** Drop a Train with its required upstream. Row starts at `rowStart`. */
export function addTrainPipeline(workflowId: string, rowStart: { x: number; y: number }): string[] {
  return addQcPipeline(workflowId, 'ml_train_regressor', rowStart)
}

/** Drop a Benchmark with its required upstream. Row starts at `rowStart`. */
export function addBenchmarkPipeline(workflowId: string, rowStart: { x: number; y: number }): string[] {
  return addQcPipeline(workflowId, 'ml_model_benchmark', rowStart)
}

/** Drop a QC-gated node with its required upstream. Row starts at `rowStart`. */
export function addQcPipeline(
  workflowId: string,
  targetType: QcPipelineTarget,
  rowStart: { x: number; y: number },
): string[] {
  const workflow = useWorkflowStore.getState().getWorkflow(workflowId)
  if (!workflow) return []
  const plan = planQcPipelineDrop(targetType, workflow.nodes.some((node) => node.type === 'scope'), rowStart)
  return applyPlan(workflowId, plan)
}

/**
 * Palette quick-add (double-click): QC-gated nodes land with their pipeline,
 * scope-hungry compute nodes land with Scope attached, every other node
 * lands alone at the next free row. Null workflow = no-op.
 */
export function quickAddNodeFromPalette(workflowId: string | null, type: string): string[] {
  if (!workflowId) return []
  const store = useWorkflowStore.getState()
  const workflow = store.getWorkflow(workflowId)
  if (!workflow) return []
  const position = nextFreeRowStart(workflow.nodes.map((node) => node.position))
  const ids = isQcPipelineTarget(type)
    ? addQcPipeline(workflowId, type, position)
    : wantsAttachedScope(type)
      ? addScopeAttached(workflowId, type, position)
      : [store.addNode(workflowId, type, position)]
  // Quick-add places nodes below the existing rows, which can be outside the
  // viewport. Ask the canvas to centre the node the user actually picked.
  const created = ids.find((id) => store.getNode(workflowId, id)?.type === type)
  if (created) store.requestNodeFocus(workflowId, created)
  return ids
}
