import type { AgentExecutionPermission, UserNodeContractPayload, UserNodeRecord } from './types'

export const emptyUserNodeContract = (): UserNodeContractPayload => ({
  id: '',
  name: '',
  category: 'User',
  version: '0.1.0',
  python_path: 'logic.py',
  python_entry: 'run',
  wiki_page_path: '',
  active: false,
  agent_execution_permission: 'run_with_approval',
  inputs: [],
  outputs: [],
  params: [],
})

export const contractFromRecord = (node: UserNodeRecord): UserNodeContractPayload => ({
  id: node.id,
  name: node.name,
  category: node.category,
  version: node.version,
  python_path: node.python_path,
  python_entry: node.python_entry,
  wiki_page_path: node.wiki_page_path ?? '',
  active: node.active,
  agent_execution_permission: node.agent_execution_permission,
  inputs: node.inputs,
  outputs: node.outputs,
  params: node.params,
})

export const asPermission = (value: string): AgentExecutionPermission =>
  value === 'prepare_only' || value === 'auto_run' ? value : 'run_with_approval'
