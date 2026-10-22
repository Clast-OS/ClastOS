import { getNodeByType } from './nodes'
import { WORKFLOW_CROSSPLOT_NODE_TYPE } from './nodes/crossplot'
import { WORKFLOW_PICKETT_NODE_TYPE } from './nodes/pickett'
import type { ConnectionValidation, PortType } from './types'

const COMPATIBLE: Record<PortType, PortType[]> = {
  well: ['well'],
  dataset: ['dataset', 'curve_float', 'curve_text'],
  scope: ['scope'],
  scope_list: ['scope', 'scope_list'],
  curve_float: ['curve_float'],
  curve_text: ['curve_text'],
  depth_selection: ['depth_selection'],
  formation_tops: ['formation_tops', 'dataset'],
  model: ['model'],
  table: ['table'],
  run_summary: ['run_summary'],
  acoustic_waveform: ['acoustic_waveform'],
  acoustic_map: ['acoustic_map'],
  trigger: ['trigger'],
}

// Train and Benchmark fit estimators: they must read the QC Audit
// clean_scope (which carries the split plan + train-only limits), never a
// raw Scope. The backend stays permissive so saved workflows and the API
// keep running, but the editor refuses new raw-scope wires going forward.
const QC_GATED_SCOPE_TARGETS = new Set(['ml_train_regressor', 'ml_model_benchmark'])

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
  if (
    targetPortId === 'scope'
    && QC_GATED_SCOPE_TARGETS.has(targetNodeType)
    && !(sourceNodeType === 'ml_qc_audit' && sourcePortId === 'clean_scope')
  ) {
    return {
      valid: false,
      reason: 'Connect the QC Audit clean_scope output instead of the raw scope — Train and Benchmark require the QC split plan for leak-free fitting',
    }
  }
  const plotLabel = targetNodeType === WORKFLOW_PICKETT_NODE_TYPE ? 'pickett plot' : 'crossplot'
  if (isCrossplotViewType(targetNodeType) && targetPortId === 'scope') {
    const valid = ['scope', 'scope_list', 'curve_float', 'run_summary'].includes(sourcePort.type)
    return valid ? { valid: true, reason: null } : { valid: false, reason: `Cannot connect ${sourcePort.type} to ${plotLabel} scope` }
  }
  if (isCrossplotViewType(targetNodeType) && ['x', 'y'].includes(targetPortId)) {
    const valid = ['curve_float', 'run_summary', 'scope'].includes(sourcePort.type)
    return valid ? { valid: true, reason: null } : { valid: false, reason: `Cannot connect ${sourcePort.type} to ${plotLabel} ${targetPortId.toUpperCase()} curve` }
  }
  const valid = COMPATIBLE[sourcePort.type]?.includes(targetPort.type) ?? false
  if (!valid) {
    return { valid: false, reason: `Cannot connect ${sourcePort.type} to ${targetPort.type}` }
  }
  return { valid: true, reason: null }
}

function isCrossplotViewType(type: string) {
  return type === WORKFLOW_CROSSPLOT_NODE_TYPE || type === WORKFLOW_PICKETT_NODE_TYPE
}

function getPorts(nodeType: string) {
  const node = getNodeByType(nodeType)
  return node ? { inputs: node.inputs, outputs: node.outputs } : undefined
}
