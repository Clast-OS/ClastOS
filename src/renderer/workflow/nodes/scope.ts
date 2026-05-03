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
  color: 'var(--color-success)',
  inputs: [],
  outputs: [
    { id: 'wells', name: 'Wells', type: 'scope_list', required: true, multiple: false },
    { id: 'scope', name: 'Scope (v1)', type: 'scope', required: false, multiple: false },
  ],
  defaultConfig: {
    selection: {
      well_ids: [],
      dataset_ids: [],
      curve_ids: [],
      interval: { mode: 'full_dataset', zonation_dataset_id: null, zone_ids: [] },
    },
    requirement: null,
  },
  configFields: [],
  editor: ScopeOraclePanel,
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
}
