export type NodeExecutionMode = 'eager' | 'lazy'

export type NodeStatus = 'idle' | 'running' | 'done' | 'error' | 'stale'

export type GlobalExecutionMode = 'eager' | 'lazy' | 'mixed'

export type PortType =
  | 'well'
  | 'dataset'
  | 'curve_float'
  | 'curve_text'
  | 'depth_selection'
  | 'formation_tops'
  | 'model'
  | 'table'
  | 'trigger'

export interface WorkflowEdge {
  id: string
  sourceNodeId: string
  sourcePortId: string
  targetNodeId: string
  targetPortId: string
}

export type OutputTarget = 'parent' | 'new'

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
  widthPercent: number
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
  lastNodeWidthPercent: number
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
