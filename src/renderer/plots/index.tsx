import { WellCanvasPlot } from './well_canvas'
import { CrossplotPlot } from './crossplot'
import { WorkflowPlot } from './workflow'
import { UserNodesPlot } from './user_nodes'
import type { PlotRegistration } from './types'

// ─────────────────────────────────────────────────
// PLOT_REGISTRY — add new plot types here only.
// Everything else updates automatically.
// ─────────────────────────────────────────────────
export const PLOT_REGISTRY: PlotRegistration[] = [
  WellCanvasPlot,
  CrossplotPlot,
  WorkflowPlot,
  UserNodesPlot,
]

export function getPlotRegistration(type: string): PlotRegistration | undefined {
  return PLOT_REGISTRY.find(r => r.type === type)
}

export function getPlotsByGroup(): Record<string, PlotRegistration[]> {
  return PLOT_REGISTRY.filter((plot) => plot.type !== 'workflow').reduce((acc, plot) => {
    const g = plot.menuGroup
    if (!acc[g]) acc[g] = []
    acc[g].push(plot)
    return acc
  }, {} as Record<string, PlotRegistration[]>)
}

export function getWorkflowNodes(category?: string): PlotRegistration[] {
  return PLOT_REGISTRY.filter((r) => r.type !== 'workflow').filter(r =>
    category ? r.node.category === category : true
  )
}

export function getAgentTools(): PlotRegistration[] {
  return PLOT_REGISTRY
}

export type { PlotRegistration, PlotDocument } from './types'
