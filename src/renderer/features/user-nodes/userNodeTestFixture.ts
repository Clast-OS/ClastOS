import type { UserNodeRecord } from './types'

export const userNodeFixture: UserNodeRecord = {
  id: 'vsh',
  name: 'Vshale',
  category: 'User',
  scope: 'project',
  version: '1.0.0',
  code_hash: 'abc',
  python_entry: 'run',
  python_path: '/tmp/vsh.py',
  contract_path: '/tmp/vsh.node.json',
  inputs: [],
  outputs: [],
  params: [{ id: 'gr_min', label: 'GR Min', type: 'number', default: 10, options: [] }],
  methods: [],
  wiki_page_path: '/tmp/vsh.md',
  active: true,
  valid: true,
  errors: [],
  agent_execution_permission: 'run_with_approval',
  agent_visible: true,
}
