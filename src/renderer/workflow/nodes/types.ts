import type { LucideIcon } from 'lucide-react'
import type { WorkflowPort } from '../../plots/types'
import type {
  NodeCanvasTemplate,
  WorkflowConfigField,
  WorkflowCustomization,
  WorkflowInputBindingRule,
  WorkflowNodeCategory,
  WorkflowNodeKind,
} from '../types'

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
  scopeHints?: {
    autoAttachScope?: boolean
    zoneModeDefault?: string
    requiredMeasurements?: string[]
    hintText?: string
  }
}
