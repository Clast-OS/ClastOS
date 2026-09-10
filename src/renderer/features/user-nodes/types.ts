export type UserNodeScope = 'global' | 'project'
export type AgentExecutionPermission = 'prepare_only' | 'run_with_approval' | 'auto_run'
export type UserNodeIoType = 'Curve' | 'DataFrame' | 'Well' | 'Project' | 'Dataset' | 'Table' | 'Summary'
export type UserNodeParamType = 'string' | 'number' | 'boolean' | 'select'

export interface UserNodeRequirement { dataset_types: string[]; measurements: string[]; curve_names: string[] }

export interface UserNodeInput {
  id: string
  label: string
  type: UserNodeIoType
  required: boolean
  multiple: boolean
  requirements: UserNodeRequirement
}

export interface UserNodeOutput {
  id: string
  label: string
  type: UserNodeIoType
  unit?: string | null; measurement?: string | null
}

export interface UserNodeParam {
  id: string
  label: string
  type: UserNodeParamType
  default?: string | number | boolean | null; unit?: string | null
  min?: string | number | null; max?: string | number | null
  options: string[]
  scope?: string | null; method?: string | null
  endpoint?: 'min' | 'max' | null
}

export interface UserNodeMethod {
  id: string
  label: string
  params: string[]
}

export interface UserNodeRecord {
  id: string; name: string; category: string
  scope: UserNodeScope
  version: string; code_hash: string | null
  python_entry: string; python_path: string; contract_path: string
  inputs: UserNodeInput[]
  outputs: UserNodeOutput[]
  params: UserNodeParam[]
  methods: UserNodeMethod[]
  wiki_page_path: string | null; active: boolean; valid: boolean
  errors: string[]
  agent_execution_permission: AgentExecutionPermission
  agent_visible: boolean
}

export interface UserNodeRunPayload { context?: Record<string, unknown>; inputs?: Record<string, unknown>; params?: Record<string, unknown>; timeout_seconds?: number }

export interface UserNodePersistedCurveOutput {
  type?: string
  curve_id: string
  curve_name: string
  well_id: string
  dataset_id: string
  source_curve_id?: string | null
  unit?: string | null
  replaced_curve_id?: string | null
  replaced_curve_ids?: string[]
}

export interface UserNodeRunResult {
  node_id: string
  status: 'done' | 'error' | 'invalid_output'
  outputs?: Record<string, unknown> | null; console?: string | null; traceback?: string | null
  duration_ms: number
  validation_errors: string[]
  persisted_outputs: UserNodePersistedCurveOutput[]
}

export interface UserNodeContractPayload {
  id: string; name: string; category: string; version: string
  python_path: string; python_entry: string
  wiki_page_path?: string | null
  active: boolean
  agent_execution_permission: AgentExecutionPermission
  inputs: UserNodeInput[]
  outputs: UserNodeOutput[]
  params: UserNodeParam[]
  methods: UserNodeMethod[]
}
