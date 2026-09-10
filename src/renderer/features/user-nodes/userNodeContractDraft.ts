import type { AgentExecutionPermission, UserNodeContractPayload, UserNodeInput, UserNodeParam, UserNodeRecord } from './types'

const normalizeInput = (input: UserNodeInput): UserNodeInput => ({
  ...input,
  required: input.required ?? true,
  multiple: input.multiple ?? false,
  requirements: input.requirements ?? { dataset_types: [], measurements: [], curve_names: [] },
})

const normalizeParam = (param: UserNodeParam): UserNodeParam => ({
  ...param,
  options: param.options ?? [],
  scope: param.scope ?? null,
  endpoint: param.endpoint ?? null,
})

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
  methods: [],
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
  inputs: node.inputs.map(normalizeInput),
  outputs: node.outputs,
  params: node.params.map(normalizeParam),
  methods: node.methods ?? [],
})

export const asPermission = (value: string): AgentExecutionPermission =>
  value === 'prepare_only' || value === 'auto_run' ? value : 'run_with_approval'
