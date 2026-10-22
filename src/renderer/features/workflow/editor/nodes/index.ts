import { getPlotRegistration, getWorkflowNodes as getPlotWorkflowNodes } from '../../..'
import { AcousticFormatNode, AcousticStcNode } from './acoustic'
import { CrossplotNode } from './crossplot'
import { DepthAlignNode } from './depthAlign'
import { PickettPlotNode } from './pickett'
import { ClusterAnalysisNode, PrincipalComponentAnalysisNode } from './machineLearning'
import { ModelBenchmarkNode, QcAuditNode } from './diagnostics'
import { PhitNode } from './phit'
import { PhysicsPriorNode } from './physics'
import { PredictRegressorNode, TrainRegressorNode } from './regressor'
import { ScopeNode } from './scope'
import { userNodeRegistration } from './userNode'
import { VshaleNode } from './vshale'
import type { WorkflowNodeRegistration } from './types'

const NODE_REGISTRY: WorkflowNodeRegistration[] = [
  ScopeNode,
  AcousticFormatNode,
  AcousticStcNode,
  VshaleNode,
  PhitNode,
  PhysicsPriorNode,
  PrincipalComponentAnalysisNode,
  ClusterAnalysisNode,
  TrainRegressorNode,
  PredictRegressorNode,
  QcAuditNode,
  ModelBenchmarkNode,
  CrossplotNode,
  PickettPlotNode,
  DepthAlignNode,
]
// Plot views with bespoke workflow handling (custom nodes or result views
// opened from workflow nodes) are never auto-adapted into palette nodes.
const BESPOKE_PLOT_NODE_TYPES = new Set(['crossplot', 'well_canvas', 'user_nodes', 'qc_coverage', 'depth_align'])
const isNode = (node: WorkflowNodeRegistration | undefined): node is WorkflowNodeRegistration => Boolean(node)

function adaptPlotNode(type: string): WorkflowNodeRegistration | undefined {
  const plot = getPlotRegistration(type)
  if (!plot || plot.type === 'workflow' || BESPOKE_PLOT_NODE_TYPES.has(plot.type)) return undefined
  return {
    type: plot.type,
    displayName: plot.displayName,
    description: plot.description,
    icon: plot.icon,
    category: plot.node.category,
    kind: plot.node.category === 'Visualization' ? 'view' : 'utility',
    color: plot.node.color,
    inputs: plot.node.inputs,
    outputs: plot.node.outputs,
    defaultConfig: { ...(plot.defaultConfig() as Record<string, unknown>), nodeLabel: plot.displayName, autoOpenView: true },
    configFields: [
      { key: 'nodeLabel', label: 'Node label', type: 'text', helpText: 'Optional label for workflow-specific naming.', placeholder: plot.displayName, required: false, defaultValue: plot.displayName },
      { key: 'autoOpenView', label: 'Auto open view', type: 'toggle', helpText: 'Open the target view after execution once engine wiring lands.', placeholder: null, required: false, defaultValue: true },
    ],
    inputBindings: {},
    customization: { config: true, inputBinding: false, outputNaming: false },
    defaultCanvasTemplate: plot.node.defaultCanvasTemplate,
  } satisfies WorkflowNodeRegistration
}

export function getNodeByType(type: string): WorkflowNodeRegistration | undefined {
  return NODE_REGISTRY.find((node) => node.type === type) ?? userNodeRegistration(type) ?? adaptPlotNode(type)
}

export function getNodesByCategory(): Record<string, WorkflowNodeRegistration[]> {
  const plotNodes = getPlotWorkflowNodes().map((plot) => adaptPlotNode(plot.type)).filter(isNode)
  return [...NODE_REGISTRY, ...plotNodes].reduce((acc, node) => {
    const c = node.category
    if (!acc[c]) acc[c] = []
    acc[c].push(node)
    return acc
  }, {} as Record<string, WorkflowNodeRegistration[]>)
}

export function getDefaultNodeConfig(type: string) {
  return { ...(getNodeByType(type)?.defaultConfig ?? {}) }
}
