import { Canvas1Plot } from './canvas-1.0/plotRegistration'
import { CrossplotPlot } from './crossplot/plotRegistration'
import { HistogramPlot } from './histogram/plotRegistration'
import { DataCoveragePlotRegistration } from './data-coverage/plotRegistration'
import { CapillaryPressurePlotRegistration } from './capillary-pressure/plotRegistration'
import { DepthAlignPlotRegistration } from './depth-align/plotRegistration'
import { UserNodesPlot } from './user-nodes/plotRegistration'
import { QcCoveragePlotRegistration } from './workflow/qcCoverageRegistration'
import { SonicLabPlotRegistration } from './sonic-lab/plotRegistration'
import { WellCanvasPlot } from './wellCanvas/plotRegistration'
import { WorkflowPlot } from './workflow/panels'
import type { PlotRegistration } from './types'

export const PLOT_REGISTRY: PlotRegistration[] = [
  WellCanvasPlot,
  Canvas1Plot,
  CrossplotPlot,
  HistogramPlot,
  WorkflowPlot,
  DataCoveragePlotRegistration,
  CapillaryPressurePlotRegistration,
  DepthAlignPlotRegistration,
  QcCoveragePlotRegistration,
  SonicLabPlotRegistration,
  UserNodesPlot,
]

export function getPlotRegistration(type: string): PlotRegistration | undefined {
  return PLOT_REGISTRY.find((plot) => plot.type === type)
}

export function getPlotsByGroup(): Record<string, PlotRegistration[]> {
  return PLOT_REGISTRY.filter((plot) => plot.type !== 'workflow').reduce((acc, plot) => {
    const group = plot.menuGroup
    if (!acc[group]) acc[group] = []
    acc[group].push(plot)
    return acc
  }, {} as Record<string, PlotRegistration[]>)
}

export function getWorkflowNodes(category?: string): PlotRegistration[] {
  return PLOT_REGISTRY
    .filter((plot) => plot.type !== 'workflow')
    .filter((plot) => (category ? plot.node.category === category : true))
}

export function getAgentTools(): PlotRegistration[] {
  return PLOT_REGISTRY
}

export type { PlotRegistration, PlotDocument } from './types'
