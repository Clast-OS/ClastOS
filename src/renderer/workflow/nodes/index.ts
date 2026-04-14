import { CanvasViewNode } from './canvas_view'
import { getPlotRegistration, getWorkflowNodes as getPlotWorkflowNodes } from '../../plots'
import { CurveSelectorNode } from './curve_selector'
import { CurveOutputNode } from './curve_output'
import { ScopeNode } from './scope'
import { WellSourceNode } from './well_source'
import { VshaleNode } from './vshale'
import { VshaleLinearNode } from './vshale_linear'
import type { WorkflowNodeRegistration } from './types'

const NODE_REGISTRY: WorkflowNodeRegistration[] = [
  WellSourceNode,
  ScopeNode,
  CurveSelectorNode,
  VshaleNode,
  VshaleLinearNode,
  CurveOutputNode,
  CanvasViewNode,
]
const isNode = (node: WorkflowNodeRegistration | undefined): node is WorkflowNodeRegistration => Boolean(node)

function adaptPlotNode(type: string): WorkflowNodeRegistration | undefined {
  const plot = getPlotRegistration(type)
  if (!plot || plot.type === 'workflow') return undefined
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
  return NODE_REGISTRY.find((node) => node.type === type) ?? adaptPlotNode(type)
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
