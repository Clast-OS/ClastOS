import type { Workflow } from '../types'

export interface QcSplitPlanView {
  planId: string
  trainWells: string[]
  blindWells: string[]
  excluded: Array<{ wellName: string; reasons: string[] }>
  status: string
}

interface SplitPlanPayload {
  plan_id?: unknown
  train_wells?: unknown
  blind_wells?: unknown
  excluded?: unknown
  status?: unknown
}

const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((item) => String(item)).filter(Boolean) : []

const excludedList = (value: unknown): QcSplitPlanView['excluded'] =>
  Array.isArray(value)
    ? value
        .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
        .map((item) => ({
          wellName: String(item.well_name ?? item.well_id ?? ''),
          reasons: stringList(item.reasons),
        }))
        .filter((item) => item.wellName)
    : []

const normalizePlan = (plan: unknown): QcSplitPlanView | null => {
  if (typeof plan !== 'object' || plan === null) return null
  const payload = plan as SplitPlanPayload
  const blindWells = stringList(payload.blind_wells)
  return {
    planId: typeof payload.plan_id === 'string' ? payload.plan_id : '',
    trainWells: stringList(payload.train_wells),
    blindWells,
    excluded: excludedList(payload.excluded),
    status: typeof payload.status === 'string' ? payload.status : '',
  }
}

/**
 * Walk upstream from the given node to the nearest QC Audit clean_scope wire
 * and surface its split plan. Pure: reads workflow edges and node outputs only.
 */
export function resolveQcSplitPlan(workflow: Workflow | undefined, nodeId: string): QcSplitPlanView | null {
  if (!workflow) return null
  const queue = [nodeId]
  const seen = new Set<string>()
  while (queue.length > 0) {
    const current = queue.shift() as string
    if (seen.has(current)) continue
    seen.add(current)
    for (const edge of workflow.edges) {
      if (edge.targetNodeId !== current) continue
      const source = workflow.nodes.find((node) => node.id === edge.sourceNodeId)
      if (source?.type === 'ml_qc_audit' && edge.sourcePortId === 'clean_scope') {
        const metadata = (source.outputs?.clean_scope as { metadata?: { split_plan?: unknown } } | undefined)?.metadata
        const plan = normalizePlan(metadata?.split_plan)
        if (plan) return plan
      }
      queue.push(edge.sourceNodeId)
    }
  }
  return null
}
