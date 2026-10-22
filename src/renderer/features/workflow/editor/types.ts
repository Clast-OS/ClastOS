export type NodeExecutionMode = 'eager' | 'lazy'

export type NodeStatus = 'idle' | 'running' | 'done' | 'error' | 'stale'

export type GlobalExecutionMode = 'eager' | 'lazy' | 'mixed'

export type PortType =
  | 'well'
  | 'dataset'
  | 'scope'
  | 'scope_list'
  | 'curve_float'
  | 'curve_text'
  | 'depth_selection'
  | 'formation_tops'
  | 'model'
  | 'table'
  | 'run_summary'
  | 'acoustic_waveform'
  | 'acoustic_map'
  | 'trigger'

export type WorkflowNodeCategory =
  | 'Selection'
  | 'Source'
  | 'QC'
  | 'Plot'
  | 'Visualization'
  | 'Computation'
  | 'Machine Learning'
  | 'Output'
  | 'Utility'
  | 'Control'

export type WorkflowNodeKind =
  | 'selection'
  | 'source'
  | 'compute'
  | 'view'
  | 'output'
  | 'utility'
  | 'control'

export type WorkflowConfigFieldType =
  | 'text'
  | 'number'
  | 'toggle'
  | 'select'
  | 'curve'
  | 'dataset'
  | 'well'

export interface WorkflowConfigOption {
  label: string
  value: string
  /** Render as a non-selectable group header (category separator inside a select). */
  disabled?: boolean
}

export interface WorkflowConfigField {
  key: string
  label: string
  type: WorkflowConfigFieldType
  helpText: string | null
  placeholder: string | null
  required: boolean
  defaultValue: string | number | boolean | null
  options?: WorkflowConfigOption[]
  /** Show this field only when another config value matches (e.g. per-method thresholds). */
  visibleWhen?: { key: string; equals: string | number | boolean }
}

export function isFieldVisible(field: WorkflowConfigField, config: Record<string, unknown>): boolean {
  const rule = field.visibleWhen
  if (!rule) return true
  return config[rule.key] === rule.equals
}

export interface WorkflowInputBindingRule {
  mode: 'curve_match' | 'dataset_match' | 'well_match'
  aliases: string[]
  curveNames: string[]
  quantityTypes: string[]
}

export interface WorkflowCustomization {
  config: boolean
  inputBinding: boolean
  outputNaming: boolean
}

export interface WorkflowEdge {
  id: string
  sourceNodeId: string
  sourcePortId: string
  targetNodeId: string
  targetPortId: string
}

export type OutputTarget = 'parent' | 'new' | 'existing'

export type OutputConflict = 'overwrite' | 'version'

export interface OutputConfig {
  target: OutputTarget
  datasetName: string
  suffix: string
  onConflict: OutputConflict
}

export interface CanvasTrackTemplate {
  label: string
  curveNames: string[]
  source: 'input' | 'output'
}

export interface NodeCanvasTemplate {
  tracks: CanvasTrackTemplate[]
}

export type NodeCanvasState = 'open' | 'closed' | 'none'

export interface WorkflowNode {
  id: string
  type: string
  position: { x: number; y: number }
  widthPx: number
  config: Record<string, unknown>
  executionMode: NodeExecutionMode
  status: NodeStatus
  error: string | null
  outputs: Record<string, unknown>
  outputConfig: OutputConfig
  canvasState: NodeCanvasState
  canvasId: string | null
  lastExecutedAt: number | null
}

export interface Workflow {
  id: string
  name: string
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
  lastNodeWidthPx: number
  globalExecutionMode: GlobalExecutionMode
  createdAt: number
  modifiedAt: number
}

export interface NodeExecutionResult {
  nodeId: string
  status: 'done' | 'error'
  outputs: Record<string, unknown>
  error: string | null
  executedAt: number
  durationMs: number
}

export interface ConnectionValidation {
  valid: boolean
  reason: string | null
}
