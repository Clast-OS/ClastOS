import type { ComponentType } from 'react'
import type { LucideIcon } from 'lucide-react'

export type PortType =
  | 'well' | 'dataset' | 'curve_float' | 'curve_text'
  | 'depth_selection' | 'formation_tops' | 'model' | 'table' | 'trigger'

export interface WorkflowPort {
  id: string
  name: string
  type: PortType
  required: boolean
  multiple: boolean
}

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

export interface AgentContext {
  activeWells: string[]
  activeProject: string | null
  selectedDepths: number[]
}

export interface PlotDocument {
  id: string
  type: string
  title: string
  config: unknown
  createdAt: number
  modifiedAt: number
}

export interface PlotComponentProps {
  documentId: string
  config: unknown
  onConfigChange: (config: unknown) => void
}

export interface PlotPropertiesProps {
  documentId: string
  config: unknown
  onConfigChange: (config: unknown) => void
}

export type SelectionType = 'depths' | 'wells' | 'curves' | 'values'

export interface PlotRegistration {
  type: string
  displayName: string
  description: string
  icon: LucideIcon
  menuGroup: 'Logs' | 'Analysis' | 'Maps' | 'Statistics'
  component: ComponentType<PlotComponentProps>
  propertiesComponent: ComponentType<PlotPropertiesProps>
  defaultConfig: () => unknown
  serialize: (config: unknown) => string
  deserialize: (data: string) => unknown
  emits: SelectionType[]
  subscribes: SelectionType[]
  node: {
    inputs: WorkflowPort[]
    outputs: WorkflowPort[]
    category: 'Source' | 'QC' | 'Visualization' | 'Computation' | 'ML' | 'Output'
    color: string
    execute: (inputs: Record<string, unknown>, config: unknown) => Promise<Record<string, unknown>>
    validate: (inputs: Record<string, unknown>, config: unknown) => ValidationResult
  }
  agent: {
    description: string
    examples: string[]
    parseIntent: (intent: string, context: AgentContext) => Partial<unknown>
    describeState: (config: unknown) => string
  }
}
