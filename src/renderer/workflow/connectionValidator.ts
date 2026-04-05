import { getPlotRegistration } from '../plots'
import { getNodeByType } from './nodes'
import type { ConnectionValidation, PortType } from './types'

const COMPATIBLE: Record<PortType, PortType[]> = {
  well: ['well'],
  dataset: ['dataset', 'curve_float', 'curve_text'],
  curve_float: ['curve_float'],
  curve_text: ['curve_text'],
  depth_selection: ['depth_selection'],
  formation_tops: ['formation_tops', 'dataset'],
  model: ['model'],
  table: ['table'],
  trigger: ['trigger'],
}

export function validateConnection(
  sourceNodeType: string,
  sourcePortId: string,
  targetNodeType: string,
  targetPortId: string,
): ConnectionValidation {
  const source = getPorts(sourceNodeType)
  const target = getPorts(targetNodeType)
  if (!source || !target) return { valid: false, reason: 'Unknown node type' }
  const sourcePort = source.outputs.find((port) => port.id === sourcePortId)
  const targetPort = target.inputs.find((port) => port.id === targetPortId)
  if (!sourcePort || !targetPort) return { valid: false, reason: 'Port not found' }
  const valid = COMPATIBLE[sourcePort.type]?.includes(targetPort.type) ?? false
  if (!valid) {
    return { valid: false, reason: `Cannot connect ${sourcePort.type} to ${targetPort.type}` }
  }
  return { valid: true, reason: null }
}

function getPorts(nodeType: string) {
  const plot = getPlotRegistration(nodeType)
  if (plot) return plot.node
  const node = getNodeByType(nodeType)
  if (node) return { inputs: node.inputs, outputs: node.outputs }
  return undefined
}
