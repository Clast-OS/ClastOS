import { Database } from 'lucide-react'
import type { WorkflowNodeRegistration } from './types'

export const WellSourceNode: WorkflowNodeRegistration = {
  type: 'well_source',
  displayName: 'Well Context',
  description: 'Explicitly defines which well downstream nodes should use.',
  icon: Database,
  category: 'Selection',
  kind: 'selection',
  color: '#10B981',
  inputs: [],
  outputs: [
    { id: 'well', name: 'Well', type: 'well', required: true, multiple: false },
  ],
  defaultConfig: { sourceMode: 'active_browser', wellName: '' },
  configFields: [
    {
      key: 'sourceMode',
      label: 'Source mode',
      type: 'select',
      helpText: 'Use the active browser well or a named well override.',
      placeholder: null,
      required: true,
      defaultValue: 'active_browser',
      options: [
        { label: 'Active browser well', value: 'active_browser' },
        { label: 'Named well', value: 'named_well' },
      ],
    },
    {
      key: 'wellName',
      label: 'Well name override',
      type: 'well',
      helpText: 'Only used when source mode is set to named well.',
      placeholder: 'Search or paste well name',
      required: false,
      defaultValue: '',
    },
  ],
  inputBindings: {},
  customization: { config: true, inputBinding: false, outputNaming: false },
  defaultCanvasTemplate: null,
}
