export type UserNodeScope = 'global' | 'project'
export type AgentExecutionPermission = 'prepare_only' | 'run_with_approval' | 'auto_run'

export interface UserNodeIo {
  id: string
  label: string
  type: string
  unit?: string | null
  measurement?: string | null
}

export interface UserNodeParam {
  id: string
  label: string
  type: string
  default?: string | number | boolean | null
  unit?: string | null
}

export interface UserNodeRecord {
  id: string
  name: string
  category: string
  scope: UserNodeScope
  version: string
  code_hash: string | null
  python_entry: string
  python_path: string
  contract_path: string
  inputs: UserNodeIo[]
  outputs: UserNodeIo[]
  params: UserNodeParam[]
  wiki_page_path: string | null
  active: boolean
  valid: boolean
  errors: string[]
  agent_execution_permission: AgentExecutionPermission
  agent_visible: boolean
}
