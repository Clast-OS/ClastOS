import type { LucideIcon } from 'lucide-react'

export type PortType =
  | 'well' | 'dataset' | 'curve_float' | 'curve_text'
  | 'depth_selection' | 'formation_tops' | 'model' | 'table' | 'trigger'

export interface WorkflowNodePort {
  id: string
  name: string
  type: PortType
  required: boolean
  multiple: boolean
}

export interface WorkflowNodeRegistration {
  type: string
  displayName: string
  description: string
  icon: LucideIcon
  category: 'Source' | 'QC' | 'Visualization' | 'Computation' | 'ML' | 'Output'
  color: string
  inputs: WorkflowNodePort[]
  outputs: WorkflowNodePort[]
  defaultConfig: Record<string, unknown>
}
