import { Filter } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const ScopeNode: WorkflowNodeRegistration = {
  type: 'scope',
  displayName: 'Scope (Query)',
  description: 'Resolve wells and datasets from the project browser for downstream workflow nodes.',
  icon: Filter,
  category: 'Source',
  kind: 'source',
  color: '#10B981',
  inputs: [],
  outputs: [
    { id: 'wells', name: 'Wells', type: 'scope_list', required: true, multiple: false },
    { id: 'scope', name: 'Scope (single)', type: 'scope', required: false, multiple: false },
  ],
  defaultConfig: { query: { wells: { ids: [], name_in: [] }, datasets: { name_in: [] }, curves: { mnemonics: ['GR'], measurement_in: ['gamma_ray'], require_all: false }, zone_mode: 'full_dataset', zone_dataset_name: '', zone_names: [] } },
  configFields: [],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
}
