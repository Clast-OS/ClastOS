import { Filter } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'
import { ScopeOraclePanel } from '../components/ScopeOraclePanel'

export const ScopeNode: WorkflowNodeRegistration = {
  type: 'scope',
  displayName: 'Scope (Oracle)',
  description: 'Proactively identify and select the best wells and curves for your workflow.',
  icon: Filter,
  category: 'Source',
  kind: 'source',
  color: '#10B981',
  inputs: [],
  outputs: [
    { id: 'wells', name: 'Wells', type: 'scope_list', required: true, multiple: false },
    { id: 'scope', name: 'Scope (v1)', type: 'scope', required: false, multiple: false },
  ],
  defaultConfig: {},
  configFields: [],
  editor: ScopeOraclePanel,
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
}
