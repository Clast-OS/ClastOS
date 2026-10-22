import type { LucideIcon } from 'lucide-react'
import type { WorkflowPort } from '../../../types'
import type {
  NodeCanvasTemplate,
  Workflow,
  WorkflowConfigField,
  WorkflowCustomization,
  WorkflowInputBindingRule,
  WorkflowNodeCategory,
  WorkflowNodeKind,
} from '../types'

export interface NodeDoubleClickContext {
  workflowId: string
  nodeId: string
  config: Record<string, unknown>
  /** Lazy lookup: only nodes that act on double-click pay for reading the workflow. */
  getWorkflow: () => Workflow | undefined
}

export interface WorkflowNodeRegistration {
  type: string
  displayName: string
  description: string
  icon: LucideIcon
  category: WorkflowNodeCategory
  kind: WorkflowNodeKind
  color: string
  inputs: WorkflowPort[]
  outputs: WorkflowPort[]
  defaultConfig: Record<string, unknown>
  configFields: WorkflowConfigField[]
  inputBindings: Record<string, WorkflowInputBindingRule>
  customization: WorkflowCustomization
  defaultCanvasTemplate: NodeCanvasTemplate | null
  editor?: React.ComponentType<{ workflowId: string; nodeId: string; config: Record<string, unknown> }>
  /** Canvas double-click action, e.g. opening a node's dedicated view. */
  onDoubleClick?: (context: NodeDoubleClickContext) => void
  scopeHints?: {
    autoAttachScope?: boolean
    zoneModeDefault?: string
    requiredMeasurements?: string[]
    hintText?: string
  }
}
